"""
P11-4: AI Executive Summary Service

Aggregates weekly pipeline metrics and produces a natural-language narrative
suitable for executive emails and scheduled reports.

LLM path uses CrewAI.  Deterministic fallback formats a structured text summary.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional


# ---------------------------------------------------------------------------
# Deterministic summary builder
# ---------------------------------------------------------------------------

def _build_deterministic_summary(stats: Dict[str, Any]) -> str:
    success_rate = stats.get("success_rate", 0.0)
    total_runs = stats.get("total_runs", 0)
    failed_runs = stats.get("failed_runs", 0)
    incidents = stats.get("incident_count", 0)
    incident_delta = stats.get("incident_delta_pct", None)
    schema_changes = stats.get("schema_changes", 0)
    critical_failures = stats.get("critical_failures", 0)
    top_pipelines = stats.get("top_failing_pipelines", [])
    period = stats.get("period_label", "This week")

    lines: List[str] = []

    # Headline
    if success_rate >= 99:
        headline = f"{period} saw exceptional data quality with a {success_rate:.1f}% pipeline success rate."
    elif success_rate >= 95:
        headline = f"{period} data quality was strong at {success_rate:.1f}% pipeline success rate."
    elif success_rate >= 85:
        headline = f"{period} data quality was acceptable at {success_rate:.1f}% success rate, with room for improvement."
    else:
        headline = f"{period} highlighted significant data quality challenges — only {success_rate:.1f}% of pipeline runs succeeded."

    lines.append(headline)

    # Run volume
    lines.append(
        f"A total of {total_runs:,} pipeline runs were executed"
        + (f", with {failed_runs:,} failures." if failed_runs else ", all of which completed successfully.")
    )

    # Incidents
    if incident_delta is not None:
        direction = "down" if incident_delta <= 0 else "up"
        lines.append(
            f"{incidents} incident{'s' if incidents != 1 else ''} were raised — "
            f"{abs(incident_delta):.0f}% {direction} from the previous period."
        )
    else:
        lines.append(f"{incidents} incident{'s' if incidents != 1 else ''} were raised this period.")

    # Schema changes
    if schema_changes > 0:
        lines.append(
            f"{schema_changes} schema change{'s were' if schema_changes != 1 else ' was'} detected across connected sources."
        )

    # Critical failures
    if critical_failures == 0:
        lines.append("No critical failures occurred, and all SLA commitments were met.")
    else:
        lines.append(
            f"{critical_failures} critical failure{'s' if critical_failures != 1 else ''} "
            f"require{'d' if critical_failures > 1 else 's'} immediate attention and may have impacted downstream consumers."
        )

    # Top failing pipelines
    if top_pipelines:
        names = ", ".join(top_pipelines[:3])
        lines.append(f"Pipelines with most failures: {names}.")

    # Closing recommendation
    if success_rate < 95:
        lines.append(
            "Recommendation: Review the top failing pipelines and consider adding format normalization rules "
            "or connection health checks to prevent recurring failures."
        )

    return " ".join(lines)


# ---------------------------------------------------------------------------
# LLM narrative generation
# ---------------------------------------------------------------------------

def _try_llm_summary(stats: Dict[str, Any]) -> Optional[str]:
    try:
        from crewai import Agent, Crew, Task, LLM

        llm = LLM(model="ollama/mistral", base_url="http://localhost:11434")
        agent = Agent(
            role="Data Quality Executive Reporter",
            goal="Write a concise, professional executive summary of pipeline health metrics for a weekly email report.",
            backstory=(
                "You are a senior data engineering manager who writes clear, insightful weekly reports "
                "for executives. You focus on business impact, trends, and actionable recommendations."
            ),
            verbose=False,
            llm=llm,
        )

        period = stats.get("period_label", "This week")
        prompt = (
            f"Period: {period}\n"
            f"Success rate: {stats.get('success_rate', 0):.1f}%\n"
            f"Total runs: {stats.get('total_runs', 0)}\n"
            f"Failed runs: {stats.get('failed_runs', 0)}\n"
            f"Incidents: {stats.get('incident_count', 0)} "
            f"({'↓' if (stats.get('incident_delta_pct') or 0) <= 0 else '↑'}"
            f"{abs(stats.get('incident_delta_pct') or 0):.0f}%)\n"
            f"Schema changes: {stats.get('schema_changes', 0)}\n"
            f"Critical failures: {stats.get('critical_failures', 0)}\n"
            f"Top failing pipelines: {', '.join(stats.get('top_failing_pipelines', []))}\n\n"
            "Write a 3-4 sentence executive summary suitable for a weekly email. "
            "Include success rate, incident trend, and one actionable recommendation. "
            "Be concise and professional. Plain text only."
        )

        task = Task(description=prompt, agent=agent, expected_output="3-4 sentence executive summary")
        crew = Crew(agents=[agent], tasks=[task], verbose=False)
        return str(crew.kickoff()).strip()
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def generate_executive_summary(
    stats: Dict[str, Any],
    provider: str = "ollama",
) -> Dict[str, Any]:
    """
    Generate an executive narrative from aggregated weekly stats.

    Expected stats keys:
      success_rate (float, 0-100)
      total_runs (int)
      failed_runs (int)
      incident_count (int)
      incident_delta_pct (float | None, negative = fewer than prior period)
      schema_changes (int)
      critical_failures (int)
      top_failing_pipelines (list[str])
      period_label (str)

    Returns:
      { summary: str, engine: "llm" | "deterministic", stats_used: dict }
    """
    if provider != "none":
        llm_summary = _try_llm_summary(stats)
        if llm_summary:
            return {"summary": llm_summary, "engine": "llm", "stats_used": stats}

    summary = _build_deterministic_summary(stats)
    return {"summary": summary, "engine": "deterministic", "stats_used": stats}
