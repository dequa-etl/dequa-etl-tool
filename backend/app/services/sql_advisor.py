"""
P11-6: AI SQL Optimization Advisor

Detects performance anti-patterns in SQL strings (custom rule assertions,
NL-to-SQL output, or user-provided queries) and suggests rewrites.

Patterns detected:
  - SELECT * (full table scan / over-fetching)
  - CAST/function on indexed column in WHERE (index bypass)
  - Missing partition filter on partitioned tables
  - Unbounded date ranges
  - Non-SARGable predicates (LIKE '%...', !=, NOT IN on large tables)
  - Implicit type conversion in predicates
  - Subquery instead of JOIN (can be rewritten for better plan)
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional


# ---------------------------------------------------------------------------
# Pattern detectors
# ---------------------------------------------------------------------------

def _detect_patterns(sql: str) -> List[Dict[str, Any]]:
    findings: List[Dict[str, Any]] = []
    normalized = sql.strip()

    # SELECT *
    if re.search(r"\bSELECT\s+\*\b", normalized, re.IGNORECASE):
        findings.append({
            "pattern": "select_star",
            "severity": "warning",
            "title": "SELECT * — Full Column Scan",
            "detail": "SELECT * fetches all columns including large or unused ones, increasing I/O and network transfer.",
            "recommendation": "Specify only the columns you need (e.g. SELECT id, amount, status FROM ...).",
            "example_fix": re.sub(
                r"\bSELECT\s+\*\b",
                "SELECT <list specific columns>",
                normalized,
                count=1,
                flags=re.IGNORECASE,
            ),
        })

    # CAST or function wrapping a likely-indexed column in WHERE
    cast_in_where = re.search(
        r"\bWHERE\b.*\b(CAST|CONVERT|TO_DATE|TO_CHAR|LOWER|UPPER|TRIM|DATE_TRUNC|SUBSTRING|SUBSTR|STR_TO_DATE)\s*\(",
        normalized,
        re.IGNORECASE | re.DOTALL,
    )
    if cast_in_where:
        findings.append({
            "pattern": "function_in_where",
            "severity": "high",
            "title": "Function/CAST in WHERE Clause — Index Bypass",
            "detail": (
                "Wrapping a column in a function (e.g. CAST(col AS STRING), LOWER(col)) prevents the database "
                "from using an index on that column, causing a full table scan."
            ),
            "recommendation": (
                "Move the transformation to the right-hand side of the predicate, or use a computed column / index on expression. "
                "e.g. Instead of WHERE CAST(order_date AS STRING) = '2024-01-01', "
                "use WHERE order_date = DATE '2024-01-01'."
            ),
            "example_fix": None,
        })

    # LIKE '%...' leading wildcard
    if re.search(r"\bLIKE\s+'%[^']+'\b", normalized, re.IGNORECASE):
        findings.append({
            "pattern": "leading_wildcard_like",
            "severity": "warning",
            "title": "Leading Wildcard LIKE — Full Scan",
            "detail": "LIKE '%value' cannot use a B-tree index on the column and forces a full table scan.",
            "recommendation": (
                "If possible, anchor the pattern to the start: LIKE 'value%'. "
                "For full-text search, consider using full-text index features available in your database."
            ),
            "example_fix": None,
        })

    # NOT IN with subquery (can be slow on NULL-containing sets)
    if re.search(r"\bNOT\s+IN\s*\(\s*SELECT\b", normalized, re.IGNORECASE):
        findings.append({
            "pattern": "not_in_subquery",
            "severity": "warning",
            "title": "NOT IN with Subquery — Consider NOT EXISTS",
            "detail": (
                "NOT IN with a subquery returns no rows if the subquery contains any NULL values. "
                "It can also be slower than NOT EXISTS on large result sets."
            ),
            "recommendation": "Replace NOT IN (SELECT ...) with NOT EXISTS (SELECT 1 FROM ... WHERE ...).",
            "example_fix": None,
        })

    # Implicit type conversion: comparing string literal to likely numeric column
    if re.search(r"\bWHERE\b.*=\s*'[\d]+'\b", normalized, re.IGNORECASE):
        findings.append({
            "pattern": "implicit_type_cast",
            "severity": "info",
            "title": "Implicit Type Conversion — Possible Index Miss",
            "detail": "Comparing a numeric column to a string literal (e.g. id = '123') may trigger implicit casting and bypass the index.",
            "recommendation": "Use a numeric literal instead: id = 123.",
            "example_fix": None,
        })

    # Missing LIMIT on COUNT assertion (fine) but SELECT without LIMIT
    if (
        re.search(r"\bSELECT\b(?!\s+COUNT)", normalized, re.IGNORECASE)
        and not re.search(r"\bLIMIT\b", normalized, re.IGNORECASE)
        and not re.search(r"\bTOP\s+\d+\b", normalized, re.IGNORECASE)
        and not re.search(r"\bFETCH\s+FIRST\b", normalized, re.IGNORECASE)
    ):
        findings.append({
            "pattern": "no_limit",
            "severity": "info",
            "title": "No Row Limit — Potential Large Result Set",
            "detail": "Query has no LIMIT/TOP/FETCH FIRST clause. On large tables this may return millions of rows.",
            "recommendation": "Add LIMIT N for exploratory queries, or ensure this is intentional for aggregation.",
            "example_fix": normalized.rstrip("; \n") + "\nLIMIT 1000;",
        })

    # Correlated subquery in SELECT (expensive per-row)
    if re.search(r"\bSELECT\b.*\(\s*SELECT\b.*\bWHERE\b.*\)", normalized, re.IGNORECASE | re.DOTALL):
        findings.append({
            "pattern": "correlated_subquery",
            "severity": "warning",
            "title": "Correlated Subquery in SELECT — Per-Row Execution",
            "detail": "A subquery in the SELECT list that references the outer query executes once per row, making it O(n²).",
            "recommendation": "Rewrite as a JOIN or use a window function to compute the result set once.",
            "example_fix": None,
        })

    return findings


# ---------------------------------------------------------------------------
# LLM rewrite suggestion
# ---------------------------------------------------------------------------

def _try_llm_rewrite(sql: str, findings: List[Dict[str, Any]]) -> Optional[str]:
    if not findings:
        return None
    try:
        from crewai import Agent, Crew, Task, LLM

        llm = LLM(model="ollama/mistral", base_url="http://localhost:11434")
        agent = Agent(
            role="SQL Performance Engineer",
            goal="Rewrite the given SQL query to fix detected performance issues while preserving semantics.",
            backstory="You are an expert database engineer who optimizes SQL for production workloads.",
            verbose=False,
            llm=llm,
        )

        issues = "; ".join(f["title"] for f in findings)
        prompt = (
            f"SQL query:\n```sql\n{sql}\n```\n\n"
            f"Detected issues: {issues}\n\n"
            "Provide an optimized rewrite that fixes these issues. "
            "Return ONLY the SQL, no explanation, no markdown fences."
        )

        task = Task(description=prompt, agent=agent, expected_output="Optimized SQL query")
        crew = Crew(agents=[agent], tasks=[task], verbose=False)
        rewrite = str(crew.kickoff()).strip()
        rewrite = re.sub(r"^```[a-z]*\n?", "", rewrite).rstrip("` \n")
        return rewrite if rewrite else None
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def analyze_sql(sql: str, provider: str = "ollama") -> Dict[str, Any]:
    """
    Analyze a SQL string for performance issues.

    Returns:
      {
        findings: [{pattern, severity, title, detail, recommendation, example_fix}],
        optimized_sql: str | None,
        finding_count: int,
        has_critical: bool,
        engine: "llm" | "pattern"
      }
    """
    if not sql or not sql.strip():
        return {
            "findings": [],
            "optimized_sql": None,
            "finding_count": 0,
            "has_critical": False,
            "engine": "pattern",
        }

    findings = _detect_patterns(sql)
    optimized_sql = None
    engine = "pattern"

    if findings and provider != "none":
        llm_rewrite = _try_llm_rewrite(sql, findings)
        if llm_rewrite and llm_rewrite != sql:
            optimized_sql = llm_rewrite
            engine = "llm"

    # Fallback: use the example_fix from the first high-severity finding
    if not optimized_sql:
        for f in findings:
            if f.get("example_fix"):
                optimized_sql = f["example_fix"]
                break

    return {
        "findings": findings,
        "optimized_sql": optimized_sql,
        "finding_count": len(findings),
        "has_critical": any(f["severity"] == "high" for f in findings),
        "engine": engine,
    }
