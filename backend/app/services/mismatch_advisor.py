"""
Phase 10 (AT9 / AT10): AI mismatch triage.

AT9 — analyze_mismatch_samples(): clusters a job's `mismatch_samples` by root
cause (case, whitespace, date format, decimal locale, currency symbols, null
synonyms, numeric precision, type coercion) and, for each fixable cluster,
emits the exact Phase 8 `format_config` rule (F1–F13) that would normalize it
away — closing the loop between the diff viewer and the Format Converter step.

AT10 — score_known_anomalies(): compares fresh mismatches against the
pipeline's `AcknowledgedAnomaly` history so recurring, already-triaged noise
is surfaced as "likely known" instead of paging someone again.
"""

import re
from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.database import models

NULL_SYNONYMS = {"", "n/a", "na", "null", "none", "nil", "-", "(null)", "nan"}

DATE_PATTERNS = [
    ("%Y-%m-%d", re.compile(r"^\d{4}-\d{2}-\d{2}$")),
    ("%m/%d/%Y", re.compile(r"^\d{1,2}/\d{1,2}/\d{4}$")),
    ("%d/%m/%Y", re.compile(r"^\d{1,2}/\d{1,2}/\d{4}$")),
    ("%d-%m-%Y", re.compile(r"^\d{1,2}-\d{1,2}-\d{4}$")),
    ("%Y/%m/%d", re.compile(r"^\d{4}/\d{1,2}/\d{1,2}$")),
    ("%Y-%m-%d %H:%M:%S", re.compile(r"^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}")),
]

CURRENCY_RE = re.compile(r"^[\$€£¥]\s?-?[\d.,]+$|^-?[\d.,]+\s?(USD|EUR|GBP|INR)$", re.IGNORECASE)


def _try_parse_date(value: str) -> Optional[datetime]:
    v = value.strip()
    for fmt, pattern in DATE_PATTERNS:
        if pattern.match(v):
            try:
                return datetime.strptime(v[:19], fmt)
            except ValueError:
                continue
    return None


def _to_number(value: str) -> Optional[float]:
    v = re.sub(r"[^\d.,\-+eE]", "", value.strip())
    if not v:
        return None
    # European 1.234,56 → 1234.56 when comma is the last separator
    if "," in v and ("." not in v or v.rfind(",") > v.rfind(".")):
        v = v.replace(".", "").replace(",", ".")
    else:
        v = v.replace(",", "")
    try:
        return float(v)
    except ValueError:
        return None


def classify_pair(source_value: str, target_value: str) -> Dict[str, Any]:
    """
    Decide why two unequal values disagree. Returns:
      {"cause", "f_rule", "format_rule": {<format_config keys>} | None}
    """
    sv, tv = str(source_value), str(target_value)

    sv_null = sv.strip().lower() in NULL_SYNONYMS
    tv_null = tv.strip().lower() in NULL_SYNONYMS
    if sv_null != tv_null or (sv_null and tv_null and sv != tv):
        return {"cause": "null_synonyms", "f_rule": "F9",
                "label": "Null synonym mismatch (\"\", N/A, null, - treated as different values)",
                "format_rule": {"null_synonyms": ["", "N/A", "null", "NULL", "None", "-", "nan"]}}

    if sv.strip() == tv.strip() and sv != tv:
        return {"cause": "whitespace", "f_rule": "F8",
                "label": "Leading/trailing whitespace only",
                "format_rule": {"trim_whitespace": True}}

    if re.sub(r"\s+", " ", sv.strip()) == re.sub(r"\s+", " ", tv.strip()):
        return {"cause": "whitespace", "f_rule": "F8",
                "label": "Internal whitespace differences",
                "format_rule": {"collapse_whitespace": True}}

    if sv.strip().lower() == tv.strip().lower():
        return {"cause": "case", "f_rule": "F7",
                "label": "Case-only difference",
                "format_rule": {"case_insensitive": True, "trim_whitespace": True}}

    sd, td = _try_parse_date(sv), _try_parse_date(tv)
    if sd and td:
        if sd == td:
            return {"cause": "date_format", "f_rule": "F1",
                    "label": "Same instant, different date format",
                    "format_rule": {"date_format_src": "auto", "date_format_tgt": "auto"}}
        if sd.date() == td.date():
            return {"cause": "date_time_component", "f_rule": "F3",
                    "label": "Same date, differing time component",
                    "format_rule": {"date_only": True}}
        delta_h = abs((sd - td).total_seconds()) / 3600.0
        if 0 < delta_h <= 14 and delta_h == int(delta_h):
            return {"cause": "timezone", "f_rule": "F2",
                    "label": f"Whole-hour offset ({int(delta_h)}h) — likely timezone difference",
                    "format_rule": {"tz_source": "local", "tz_target": "UTC"}}
        return {"cause": "date_value", "f_rule": None,
                "label": "Genuinely different dates", "format_rule": None}

    sn, tn = _to_number(sv), _to_number(tv)
    if sn is not None and tn is not None:
        if sn == tn:
            if CURRENCY_RE.match(sv.strip()) or CURRENCY_RE.match(tv.strip()):
                return {"cause": "currency_format", "f_rule": "F6",
                        "label": "Currency symbol/unit formatting only",
                        "format_rule": {"currency_strip": True}}
            # A comma in either value means locale separators are in play;
            # plain "123" vs "123.0" is a type/representation difference instead.
            if "," in sv or "," in tv:
                return {"cause": "decimal_locale", "f_rule": "F4",
                        "label": "Decimal/thousands separator locale difference",
                        "format_rule": {"decimal_separator": "auto", "type_coerce": True}}
            return {"cause": "type_coercion", "f_rule": "F13",
                    "label": "Equal numbers stored as different types/strings",
                    "format_rule": {"type_coerce": True}}
        denom = max(abs(sn), abs(tn), 1e-9)
        if abs(sn - tn) / denom < 0.001 or abs(sn - tn) < 0.01:
            decimals = 2
            return {"cause": "numeric_precision", "f_rule": "F5",
                    "label": "Sub-cent rounding/precision difference",
                    "format_rule": {"numeric_tolerance": decimals, "type_coerce": True}}
        return {"cause": "numeric_value", "f_rule": None,
                "label": "Genuinely different numeric values", "format_rule": None}

    return {"cause": "value_difference", "f_rule": None,
            "label": "Genuine value difference — investigate upstream transformation",
            "format_rule": None}


def analyze_mismatch_samples(samples: List[Dict[str, Any]]) -> Dict[str, Any]:
    """AT9: Cluster mismatch samples by cause and suggest format_config fixes."""
    clusters: Dict[str, Dict[str, Any]] = {}
    fixable = 0
    value_mismatches = 0

    for s in samples or []:
        if s.get("type") != "Value Mismatch":
            continue
        value_mismatches += 1
        verdict = classify_pair(s.get("source_value", ""), s.get("target_value", ""))
        ckey = f"{verdict['cause']}::{s.get('column')}"
        cluster = clusters.setdefault(ckey, {
            "cause": verdict["cause"],
            "label": verdict["label"],
            "column": s.get("column"),
            "f_rule": verdict["f_rule"],
            "suggested_format_rule": verdict["format_rule"],
            "count": 0,
            "examples": [],
        })
        cluster["count"] += 1
        if len(cluster["examples"]) < 3:
            cluster["examples"].append({
                "key": s.get("key"),
                "source_value": s.get("source_value"),
                "target_value": s.get("target_value"),
            })
        if verdict["format_rule"] is not None:
            fixable += 1

    ordered = sorted(clusters.values(), key=lambda c: -c["count"])

    # Roll the per-column suggestions into a ready-to-apply format_config patch
    config_patch: Dict[str, Dict[str, Any]] = defaultdict(dict)
    for c in ordered:
        if c["suggested_format_rule"] and c["column"]:
            config_patch[c["column"]].update(c["suggested_format_rule"])

    return {
        "total_samples_analyzed": value_mismatches,
        "formatting_fixable": fixable,
        "genuine_differences": value_mismatches - fixable,
        "fixable_percent": round(fixable / value_mismatches * 100, 1) if value_mismatches else 0.0,
        "clusters": ordered,
        "format_config_patch": {"columns": dict(config_patch)} if config_patch else None,
        "summary": _build_summary(ordered, value_mismatches, fixable),
    }


def _build_summary(clusters: List[Dict[str, Any]], total: int, fixable: int) -> str:
    if not total:
        return "No value mismatches were captured for this run — nothing to triage."
    parts = [f"Analyzed {total} mismatched value samples across {len(clusters)} cluster(s)."]
    if fixable:
        pct = round(fixable / total * 100)
        parts.append(f"{pct}% look like formatting differences that a Format Rule (Phase 8) can normalize away.")
    top = clusters[0] if clusters else None
    if top:
        parts.append(f"Largest cluster: {top['count']}× \"{top['label']}\" on column '{top['column']}'"
                     + (f" — suggested fix: {top['f_rule']}." if top["f_rule"] else " — needs manual investigation."))
    return " ".join(parts)


# --------------------------------------------------------------------------- #
# AT10: False-positive suppression scoring                                    #
# --------------------------------------------------------------------------- #

def score_known_anomalies(db: Session, pipeline_id: int,
                          samples: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    AT10: Score fresh mismatch samples against the AcknowledgedAnomaly history.
    exact   — same key + column already acknowledged
    column  — the same column has ≥3 acknowledged entries (recurring known noise)
    """
    acked = db.query(models.AcknowledgedAnomaly).filter(
        models.AcknowledgedAnomaly.pipeline_id == pipeline_id
    ).all()
    if not acked:
        return {"acknowledged_history": 0, "scored": [], "likely_known": 0}

    exact = {(a.key_value, a.column_name) for a in acked}
    all_key = {a.key_value for a in acked if a.column_name is None}
    col_counts: Dict[str, int] = defaultdict(int)
    reasons: Dict[str, str] = {}
    for a in acked:
        if a.column_name:
            col_counts[a.column_name] += 1
            if a.reason and a.column_name not in reasons:
                reasons[a.column_name] = a.reason

    scored = []
    likely_known = 0
    for s in samples or []:
        key, column = str(s.get("key")), s.get("column")
        match, confidence, why = None, 0.0, None
        if (key, column) in exact or key in all_key:
            match, confidence = "exact", 1.0
            why = "This exact key/column pair was previously acknowledged."
        elif column and col_counts.get(column, 0) >= 3:
            match, confidence = "column_pattern", min(0.9, 0.5 + col_counts[column] * 0.1)
            why = (f"Column '{column}' has {col_counts[column]} acknowledged anomalies"
                   + (f" (last reason: {reasons.get(column)})" if reasons.get(column) else "")
                   + " — likely the same known issue.")
        if match:
            likely_known += 1
            scored.append({
                "key": key, "column": column,
                "match_type": match, "confidence": round(confidence, 2),
                "explanation": why,
            })

    return {
        "acknowledged_history": len(acked),
        "scored": scored,
        "likely_known": likely_known,
        "summary": (
            f"{likely_known} of {len(samples or [])} mismatches match previously acknowledged "
            f"anomalies and are likely known issues." if likely_known else
            "No fresh mismatches match the acknowledged-anomaly history."
        ),
    }
