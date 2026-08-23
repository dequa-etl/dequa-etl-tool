"""
P11-3: Alert Deduplication Service

When many alerts fire in a short window (same tenant), this service groups them
by likely root cause and returns a consolidated incident suggestion.

Algorithm:
  1. Collect all NotificationChannel alerts fired in the last N minutes.
  2. Group fired pipeline IDs by shared error category using keyword matching.
  3. Call LLM to produce a root-cause headline if ≥ threshold alerts share a group.
  4. Return a proposed consolidated incident payload.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional


# ---------------------------------------------------------------------------
# Error category taxonomy
# ---------------------------------------------------------------------------

CATEGORIES = {
    "connection_failure": ["connection refused", "timeout", "authentication failed", "host unreachable", "ssl error", "network"],
    "schema_drift": ["column", "schema", "missing field", "unexpected column", "type mismatch"],
    "volume_anomaly": ["row count", "volume", "empty table", "no rows", "count mismatch"],
    "format_mismatch": ["format", "date", "currency", "decimal", "encoding", "cast"],
    "permission_error": ["permission denied", "access denied", "unauthorized", "403", "privilege"],
    "resource_exhaustion": ["memory", "disk", "quota", "cpu", "out of memory", "oom"],
}


def _categorize(error_text: str) -> str:
    text = (error_text or "").lower()
    for cat, keywords in CATEGORIES.items():
        if any(kw in text for kw in keywords):
            return cat
    return "unknown"


# ---------------------------------------------------------------------------
# LLM root-cause headline
# ---------------------------------------------------------------------------

def _try_llm_headline(category: str, pipeline_names: List[str], sample_errors: List[str]) -> Optional[str]:
    try:
        from crewai import Agent, Crew, Task, LLM

        llm = LLM(model="ollama/mistral", base_url="http://localhost:11434")
        agent = Agent(
            role="Incident Deduplication Analyst",
            goal="Write a concise root-cause headline for a group of related pipeline failures.",
            backstory="You are a data reliability engineer who identifies common root causes across multiple pipeline alerts.",
            verbose=False,
            llm=llm,
        )

        pipelines_text = ", ".join(pipeline_names[:5])
        errors_text = "\n".join(f"- {e}" for e in sample_errors[:3])
        prompt = (
            f"Category: {category}\n"
            f"Affected pipelines: {pipelines_text}\n"
            f"Sample errors:\n{errors_text}\n\n"
            "Write a single concise sentence (≤20 words) describing the shared root cause."
        )

        task = Task(description=prompt, agent=agent, expected_output="One sentence root cause")
        crew = Crew(agents=[agent], tasks=[task], verbose=False)
        return str(crew.kickoff()).strip().rstrip(".")
    except Exception:
        return None


_CATEGORY_HEADLINES = {
    "connection_failure": "Shared database connection failure across multiple pipelines",
    "schema_drift": "Schema change in a shared source caused cascading validation failures",
    "volume_anomaly": "Upstream data load produced abnormal row counts affecting multiple pipelines",
    "format_mismatch": "Format incompatibility between source and target systems",
    "permission_error": "Permission or credential issue affecting multiple pipeline connections",
    "resource_exhaustion": "Infrastructure resource exhaustion causing widespread pipeline failures",
    "unknown": "Multiple pipeline failures with a potentially shared root cause",
}


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def deduplicate_alerts(
    alert_items: List[Dict[str, Any]],
    window_minutes: int = 60,
    min_group_size: int = 3,
    provider: str = "ollama",
) -> Dict[str, Any]:
    """
    Deduplicate a list of alert dicts into consolidated incident suggestions.

    Each alert_item should have:
      pipeline_id, pipeline_name, error_text, fired_at (ISO string)

    Returns:
      {
        groups: [{
          category, headline, pipeline_ids, pipeline_names,
          alert_count, recommendation, consolidated_title, consolidated_description
        }],
        total_alerts: int,
        deduplication_ratio: float   (1 - groups/alerts)
      }
    """
    if not alert_items:
        return {"groups": [], "total_alerts": 0, "deduplication_ratio": 0.0}

    # Filter by time window
    cutoff = datetime.utcnow() - timedelta(minutes=window_minutes)
    recent = []
    for item in alert_items:
        try:
            fired_at = datetime.fromisoformat(item.get("fired_at", datetime.utcnow().isoformat()))
            if fired_at >= cutoff:
                recent.append(item)
        except Exception:
            recent.append(item)

    if not recent:
        return {"groups": [], "total_alerts": 0, "deduplication_ratio": 0.0}

    # Group by error category
    category_groups: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for item in recent:
        cat = _categorize(item.get("error_text", ""))
        category_groups[cat].append(item)

    groups = []
    for cat, items in category_groups.items():
        if len(items) < min_group_size:
            # Small groups — still surface individually, just not consolidated
            continue

        pipeline_ids = list({it["pipeline_id"] for it in items})
        pipeline_names = list({it.get("pipeline_name", f"Pipeline {it['pipeline_id']}") for it in items})
        sample_errors = [it.get("error_text", "") for it in items[:3] if it.get("error_text")]

        headline = _CATEGORY_HEADLINES.get(cat, _CATEGORY_HEADLINES["unknown"])
        if provider != "none":
            llm_headline = _try_llm_headline(cat, pipeline_names, sample_errors)
            if llm_headline:
                headline = llm_headline

        consolidated_title = f"[GROUPED] {headline}"
        consolidated_description = (
            f"**Root Cause:** {headline}\n\n"
            f"**Affected Pipelines ({len(pipeline_ids)}):** {', '.join(pipeline_names[:5])}"
            + (f" and {len(pipeline_names) - 5} more" if len(pipeline_names) > 5 else "") + "\n\n"
            f"**Alert Count:** {len(items)} alerts in the last {window_minutes} minutes\n\n"
            f"**Recommendation:** Investigate the shared {cat.replace('_', ' ')} and resolve at the source "
            f"before addressing individual pipeline failures."
        )

        groups.append({
            "category": cat,
            "headline": headline,
            "pipeline_ids": pipeline_ids,
            "pipeline_names": pipeline_names,
            "alert_count": len(items),
            "recommendation": f"Fix the shared {cat.replace('_', ' ')} to resolve all {len(items)} alerts at once.",
            "consolidated_title": consolidated_title,
            "consolidated_description": consolidated_description,
        })

    total = len(recent)
    dedup_ratio = round(1 - len(groups) / max(total, 1), 3)

    return {
        "groups": groups,
        "total_alerts": total,
        "deduplication_ratio": dedup_ratio,
    }
