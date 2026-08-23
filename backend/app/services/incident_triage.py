"""
P11-1: Incident Auto-Triage Service

Analyzes failed pipeline/job context and produces:
  - severity  (critical / high / medium / low)
  - predicted_impact  (plain-text business impact)
  - suggested_owner   (email or team name)
  - confidence_score  (0.0–1.0)
  - evidence          (list of supporting facts)

LLM path uses CrewAI; deterministic fallback activates when LLM is unavailable.
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional


# ---------------------------------------------------------------------------
# Deterministic triage logic
# ---------------------------------------------------------------------------

CRITICAL_KEYWORDS = [
    "revenue", "payment", "finance", "billing", "transaction", "order",
    "customer", "prod", "production", "gold",
]

HIGH_KEYWORDS = [
    "reporting", "dashboard", "analytics", "summary", "sla", "compliance",
    "silver", "mart",
]

MEDIUM_KEYWORDS = [
    "staging", "dev", "test", "bronze", "raw", "landing",
]


def _severity_from_context(pipeline_name: str, table_names: List[str], error_text: str) -> str:
    text = " ".join([pipeline_name] + table_names + [error_text]).lower()
    if any(kw in text for kw in CRITICAL_KEYWORDS):
        return "critical"
    if any(kw in text for kw in HIGH_KEYWORDS):
        return "high"
    if any(kw in text for kw in MEDIUM_KEYWORDS):
        return "medium"
    return "medium"


def _impact_from_severity(severity: str, pipeline_name: str, table_names: List[str]) -> str:
    tables = ", ".join(table_names[:3]) if table_names else "unknown tables"
    if severity == "critical":
        return (
            f"Pipeline '{pipeline_name}' failed on {tables}. "
            "Revenue-sensitive or customer-facing data may be stale. "
            "Finance dashboards and downstream reports are likely delayed."
        )
    if severity == "high":
        return (
            f"Pipeline '{pipeline_name}' failed on {tables}. "
            "Reporting and analytics layers may show inconsistent data. "
            "SLA breach risk if not resolved within 2 hours."
        )
    return (
        f"Pipeline '{pipeline_name}' failed on {tables}. "
        "Non-critical data layer affected. Downstream impact is limited but should be investigated."
    )


def _suggest_owner(pipeline_name: str, created_by: Optional[str], tags: List[str]) -> str:
    if created_by:
        return created_by
    name_lower = pipeline_name.lower()
    if any(k in name_lower for k in ["finance", "payment", "billing", "revenue"]):
        return "finance-data-team@company.com"
    if any(k in name_lower for k in ["customer", "crm", "marketing"]):
        return "marketing-data-team@company.com"
    if any(k in name_lower for k in ["product", "analytics", "report"]):
        return "analytics-team@company.com"
    return "data-engineering@company.com"


def _build_evidence(
    pipeline_name: str,
    error_text: str,
    mismatch_count: int,
    schema_drift: bool,
    row_count_delta: Optional[int],
) -> List[str]:
    evidence: List[str] = []
    if error_text:
        # Extract first meaningful line
        first_line = next((l.strip() for l in error_text.splitlines() if l.strip()), error_text[:120])
        evidence.append(f"Error: {first_line}")
    if mismatch_count > 0:
        evidence.append(f"{mismatch_count:,} row mismatches detected between source and target")
    if schema_drift:
        evidence.append("Schema drift detected — column structure changed since last run")
    if row_count_delta is not None and abs(row_count_delta) > 0:
        direction = "gain" if row_count_delta > 0 else "loss"
        evidence.append(f"Row count {direction} of {abs(row_count_delta):,} rows vs baseline")
    if not evidence:
        evidence.append(f"Pipeline '{pipeline_name}' reported a failure status")
    return evidence


# ---------------------------------------------------------------------------
# LLM-backed triage (CrewAI, graceful degradation)
# ---------------------------------------------------------------------------

def _try_llm_triage(context: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    try:
        from crewai import Agent, Crew, Task, LLM

        llm = LLM(model="ollama/mistral", base_url="http://localhost:11434")

        agent = Agent(
            role="Incident Triage Specialist",
            goal="Assess ETL pipeline failure severity and recommend an owner and remediation path.",
            backstory=(
                "You are a senior data reliability engineer who triages pipeline failures. "
                "You evaluate business impact, assign severity, and suggest the right team to fix the issue."
            ),
            verbose=False,
            llm=llm,
        )

        prompt = (
            f"Pipeline: {context['pipeline_name']}\n"
            f"Source table: {context.get('source_table', 'unknown')}\n"
            f"Target table: {context.get('target_table', 'unknown')}\n"
            f"Error: {context.get('error_text', 'unknown')}\n"
            f"Mismatch rows: {context.get('mismatch_count', 0)}\n"
            f"Schema drift: {context.get('schema_drift', False)}\n\n"
            "Respond in JSON with keys: severity (critical/high/medium/low), "
            "predicted_impact (string), suggested_owner (email), confidence_score (0-1), "
            "evidence (list of strings). No markdown fences."
        )

        task = Task(description=prompt, agent=agent, expected_output="JSON triage object")
        crew = Crew(agents=[agent], tasks=[task], verbose=False)
        raw = crew.kickoff()

        import json
        text = str(raw).strip()
        # strip potential markdown fences
        text = re.sub(r"^```[a-z]*\n?", "", text).rstrip("` \n")
        result = json.loads(text)
        result["engine"] = "llm"
        return result
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def triage_incident(
    pipeline_name: str,
    source_table: str = "",
    target_table: str = "",
    error_text: str = "",
    mismatch_count: int = 0,
    schema_drift: bool = False,
    row_count_delta: Optional[int] = None,
    created_by: Optional[str] = None,
    tags: Optional[List[str]] = None,
    provider: str = "ollama",
) -> Dict[str, Any]:
    """
    Main entry point. Returns a triage dict:
    {
      severity, predicted_impact, suggested_owner,
      confidence_score, evidence, engine
    }
    """
    tags = tags or []
    table_names = [t for t in [source_table, target_table] if t]

    context = {
        "pipeline_name": pipeline_name,
        "source_table": source_table,
        "target_table": target_table,
        "error_text": error_text,
        "mismatch_count": mismatch_count,
        "schema_drift": schema_drift,
        "row_count_delta": row_count_delta,
        "created_by": created_by,
        "tags": tags,
    }

    # Try LLM first
    if provider != "none":
        llm_result = _try_llm_triage(context)
        if llm_result:
            return llm_result

    # Deterministic fallback
    severity = _severity_from_context(pipeline_name, table_names, error_text)
    impact = _impact_from_severity(severity, pipeline_name, table_names)
    owner = _suggest_owner(pipeline_name, created_by, tags)
    evidence = _build_evidence(pipeline_name, error_text, mismatch_count, schema_drift, row_count_delta)

    confidence = 0.7 if severity == "critical" else 0.6
    if mismatch_count > 1000:
        confidence = min(confidence + 0.15, 0.95)
    if schema_drift:
        confidence = min(confidence + 0.1, 0.95)

    return {
        "severity": severity,
        "predicted_impact": impact,
        "suggested_owner": owner,
        "confidence_score": round(confidence, 2),
        "evidence": evidence,
        "engine": "deterministic",
    }
