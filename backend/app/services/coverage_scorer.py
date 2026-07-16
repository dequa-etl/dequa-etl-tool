"""
P11-5: Validation Coverage Scorer

Analyses a pipeline's validation_rules and reports which check categories
are covered and which are missing, producing a 0-100 coverage score.

Check categories:
  null_checks       — at least one not_null rule
  uniqueness        — at least one unique rule
  range_checks      — min_value / max_value / accepted_values
  freshness         — freshness rule
  schema_checks     — schema / referential_integrity rule
  volume_checks     — custom_sql with row count assertion
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional


# ---------------------------------------------------------------------------
# Category detection
# ---------------------------------------------------------------------------

CATEGORIES = {
    "null_checks": {
        "label": "Null Checks",
        "rule_types": {"not_null"},
        "description": "Ensures required columns never contain NULL values.",
    },
    "uniqueness": {
        "label": "Uniqueness Checks",
        "rule_types": {"unique"},
        "description": "Detects duplicate values in key or identifier columns.",
    },
    "range_checks": {
        "label": "Range & Value Checks",
        "rule_types": {"min_value", "max_value", "accepted_values", "regex"},
        "description": "Validates column values are within expected bounds or formats.",
    },
    "freshness": {
        "label": "Freshness Checks",
        "rule_types": {"freshness"},
        "description": "Verifies data arrived within the expected time window.",
    },
    "schema_checks": {
        "label": "Schema / Referential Integrity",
        "rule_types": {"referential_integrity", "schema"},
        "description": "Checks column structure and foreign key relationships.",
    },
    "volume_checks": {
        "label": "Volume / Row Count Checks",
        "rule_types": {"custom_sql", "partition_completeness"},
        "description": "Row count assertions that detect empty or truncated loads.",
    },
}


def _covered_categories(rules: List[Dict[str, Any]]) -> Dict[str, bool]:
    covered = {cat: False for cat in CATEGORIES}
    for rule in rules:
        rule_type = (rule.get("rule") or rule.get("type") or "").lower()
        for cat, meta in CATEGORIES.items():
            if rule_type in meta["rule_types"]:
                covered[cat] = True
    return covered


def _recommendation_for(category: str) -> Dict[str, Any]:
    meta = CATEGORIES[category]
    suggestions = {
        "null_checks": {
            "rule": "not_null",
            "hint": "Add a not_null rule on your key or required columns (e.g. id, email, order_date).",
        },
        "uniqueness": {
            "rule": "unique",
            "hint": "Add a unique rule on primary key columns to detect duplicate loads.",
        },
        "range_checks": {
            "rule": "min_value",
            "hint": "Add min_value / max_value rules on numeric columns (e.g. amount > 0) or accepted_values on categorical columns.",
        },
        "freshness": {
            "rule": "freshness",
            "hint": "Add a freshness rule specifying the max hours since last data arrival.",
        },
        "schema_checks": {
            "rule": "referential_integrity",
            "hint": "Add a referential_integrity rule to validate foreign key relationships with the target table.",
        },
        "volume_checks": {
            "rule": "custom_sql",
            "hint": "Add a custom_sql rule: SELECT COUNT(*) FROM {table} — assert count > 0 to detect empty loads.",
        },
    }
    return {
        "category": category,
        "label": meta["label"],
        "description": meta["description"],
        **suggestions.get(category, {}),
    }


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def score_pipeline_coverage(
    pipeline_id: int,
    pipeline_name: str,
    validation_rules: Optional[List[Dict[str, Any]]],
) -> Dict[str, Any]:
    """
    Returns a coverage report for a single pipeline.

    {
      pipeline_id, pipeline_name,
      coverage_score (0-100),
      covered_categories: [{category, label, covered}],
      missing_categories: [{category, label, description, rule, hint}],
      total_rules: int,
    }
    """
    rules = validation_rules or []
    covered = _covered_categories(rules)

    covered_list = [
        {"category": cat, "label": CATEGORIES[cat]["label"], "covered": covered[cat]}
        for cat in CATEGORIES
    ]
    missing_list = [
        _recommendation_for(cat)
        for cat, is_covered in covered.items()
        if not is_covered
    ]

    covered_count = sum(1 for v in covered.values() if v)
    total_cats = len(CATEGORIES)
    score = round((covered_count / total_cats) * 100)

    grade = "A" if score >= 90 else "B" if score >= 75 else "C" if score >= 50 else "D"

    return {
        "pipeline_id": pipeline_id,
        "pipeline_name": pipeline_name,
        "coverage_score": score,
        "grade": grade,
        "covered_count": covered_count,
        "total_categories": total_cats,
        "total_rules": len(rules),
        "covered_categories": covered_list,
        "missing_categories": missing_list,
        "summary": (
            f"Pipeline covers {covered_count} of {total_cats} check categories ({score}%). "
            + (
                "Excellent coverage — all major check types are configured."
                if score == 100
                else f"Add {len(missing_list)} more check type{'s' if len(missing_list) != 1 else ''} to reach full coverage."
            )
        ),
    }
