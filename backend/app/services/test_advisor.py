"""
Phase 10 (AT2/AT3/AT4/AT5/AT11): AI-driven test and rule generation.

All generators work from the AT1 profile produced by data_profiler.profile_table().
LLM-backed paths (rule suggestion, NL rule compilation) attempt the CrewAI
agent first and always fall back to the deterministic engines below, so the
features keep working when Ollama/OpenAI/Gemini are offline — the same
degrade-gracefully pattern used across the AI endpoints.

Rule dictionaries are emitted in the exact shape validation_engine.py consumes:
  {"column": str, "rule": "not_null|unique|min_value|max_value|regex|custom_sql",
   "value": ..., "target": "Source"|"Target"}
plus advisory metadata ("reason", "confidence", "source") the engine ignores.
"""

import json
import random
import re
from typing import Any, Dict, List, Optional

SEMANTIC_REGEX = {
    "email": r"^[\w.+-]+@[\w-]+\.[\w.-]+$",
    "url": r"^https?://.+",
    "uuid": r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
    "phone": r"^\+?[\d\s().-]{7,20}$",
    "zip_code": r"^\d{5}(-\d{4})?$",
    "ip_address": r"^\d{1,3}(\.\d{1,3}){3}$",
}


# --------------------------------------------------------------------------- #
# AT2: Profile → suggested validation rules                                   #
# --------------------------------------------------------------------------- #

def suggest_rules_from_profile(profile: Dict[str, Any], target_side: str = "Source") -> List[Dict[str, Any]]:
    """Deterministic rule suggester — heuristics over the AT1 profile."""
    suggestions: List[Dict[str, Any]] = []

    def add(column: str, rule: str, value: Any, reason: str, confidence: float):
        suggestions.append({
            "column": column,
            "rule": rule,
            "value": value,
            "target": target_side,
            "reason": reason,
            "confidence": round(confidence, 2),
            "source": "heuristic",
        })

    for col in profile.get("columns", []):
        name = col["name"]
        sampled = profile.get("sampled_rows", 0)

        # Columns that are never null in the sample should stay that way
        if sampled >= 50 and col.get("null_count", 0) == 0:
            add(name, "not_null", None,
                f"0 of {sampled} sampled rows are NULL — column appears mandatory.", 0.9)

        # Unique key candidates
        if col.get("is_unique") and sampled >= 50:
            add(name, "unique", None,
                f"All {sampled} sampled values are distinct — likely a key or natural identifier.", 0.85)

        # Numeric range guards (pad observed bounds by 10% headroom)
        if col.get("inferred_type") == "numeric" and "min" in col:
            cmin, cmax = col["min"], col["max"]
            if col.get("negative_count", 0) == 0 and cmin >= 0:
                add(name, "min_value", 0,
                    "No negative values observed — guard against sign-flip regressions.", 0.8)
            if cmax > 0:
                headroom = cmax + abs(cmax) * 0.1
                add(name, "max_value", round(headroom, 4),
                    f"Observed maximum {cmax} — alert if values exceed +10% headroom.", 0.6)

        # Accepted-values for low-cardinality columns → regex alternation
        if col.get("is_low_cardinality") and col.get("top_values") and sampled >= 50:
            values = [v["value"] for v in col["top_values"]]
            if all(len(str(v)) <= 40 for v in values) and len(values) <= 10:
                pattern = "^(" + "|".join(re.escape(str(v)) for v in values) + ")$"
                add(name, "regex", pattern,
                    f"Only {len(values)} distinct values observed: {', '.join(map(str, values[:5]))}…"
                    if len(values) > 5 else
                    f"Only {len(values)} distinct values observed: {', '.join(map(str, values))}.",
                    0.7)

        # Semantic format guards
        sem = col.get("semantic_type")
        if sem in SEMANTIC_REGEX:
            add(name, "regex", SEMANTIC_REGEX[sem],
                f"Values match the {sem} format — enforce it going forward.", 0.75)

    return suggestions


def suggest_rules_ai(profile: Dict[str, Any], provider: Optional[str] = None,
                     target_side: str = "Source") -> Dict[str, Any]:
    """
    AT2: LLM-first rule suggestion with deterministic fallback.
    Returns {"rules": [...], "engine": "llm"|"heuristic"}.
    """
    compact = {
        "table": profile.get("table"),
        "total_rows": profile.get("total_rows"),
        "columns": [
            {k: c.get(k) for k in (
                "name", "inferred_type", "semantic_type", "null_percent",
                "distinct_percent", "is_unique", "min", "max", "top_values")
             if c.get(k) is not None}
            for c in profile.get("columns", [])
        ],
    }
    try:
        from app.agents.crew import ETLAgentCrew
        raw = ETLAgentCrew().suggest_validation_rules(json.dumps(compact), provider)
        parsed = json.loads(_extract_json_array(str(raw)))
        rules = []
        for r in parsed:
            if not isinstance(r, dict) or "column" not in r or "rule" not in r:
                continue
            if r["rule"] not in ("not_null", "unique", "min_value", "max_value", "regex", "freshness", "custom_sql"):
                continue
            r.setdefault("target", target_side)
            r.setdefault("confidence", 0.7)
            r["source"] = "llm"
            rules.append(r)
        if rules:
            return {"rules": rules, "engine": "llm"}
    except Exception:
        pass
    return {"rules": suggest_rules_from_profile(profile, target_side), "engine": "heuristic"}


def _extract_json_array(text: str) -> str:
    match = re.search(r"\[.*\]", text, re.DOTALL)
    if not match:
        raise ValueError("No JSON array in LLM output")
    return match.group(0)


# --------------------------------------------------------------------------- #
# AT3: Natural language → validation rule                                     #
# --------------------------------------------------------------------------- #

def compile_nl_rule_deterministic(text: str, columns: List[str],
                                  table_name: str = "", target_side: str = "Source") -> Dict[str, Any]:
    """Pattern-match common phrasings into engine-compatible rules."""
    t = text.lower().strip()

    def find_column() -> Optional[str]:
        # Longest column name mentioned wins ("total_amount" over "amount")
        hits = [c for c in columns if c.lower() in t or c.lower().replace("_", " ") in t]
        return max(hits, key=len) if hits else None

    col = find_column()
    base = {"target": target_side, "source": "nl_compiler", "confidence": 0.7,
            "reason": f'Compiled from: "{text}"'}

    if col:
        if re.search(r"(never|not|no)\s+(be\s+)?(null|empty|missing|blank)", t) or "required" in t or "mandatory" in t:
            return {**base, "column": col, "rule": "not_null", "value": None}
        if "unique" in t or "duplicate" in t or "distinct" in t:
            return {**base, "column": col, "rule": "unique", "value": None}
        if re.search(r"(never|not|no).{0,20}negative", t) or "positive" in t or ">= 0" in t or "non-negative" in t:
            return {**base, "column": col, "rule": "min_value", "value": 0}

        m = re.search(r"between\s+(-?[\d.]+)\s+and\s+(-?[\d.]+)", t)
        if m:
            lo, hi = float(m.group(1)), float(m.group(2))
            return {**base, "column": col, "rule": "custom_sql", "name": f"{col}_between_{lo}_{hi}",
                    "sql": f"SELECT COUNT(1) FROM {{table}} WHERE {col} < {lo} OR {col} > {hi}",
                    "threshold": 0, "description": f"{col} must stay between {lo} and {hi}"}

        m = re.search(r"(at least|greater than( or equal to)?|above|minimum( of)?|>=?)\s*(-?[\d.]+)", t)
        if m:
            return {**base, "column": col, "rule": "min_value", "value": float(m.group(4))}
        m = re.search(r"(at most|less than( or equal to)?|below|under|maximum( of)?|<=?)\s*(-?[\d.]+)", t)
        if m:
            return {**base, "column": col, "rule": "max_value", "value": float(m.group(4))}

        for sem, pattern in SEMANTIC_REGEX.items():
            if sem.replace("_", " ") in t:
                return {**base, "column": col, "rule": "regex", "value": pattern}

        # Freshness must be checked before the accepted-values pattern below:
        # "updated within 24 hours" would otherwise match the "\bin\b" branch.
        freshness_context = any(word in t for word in ("fresh", "recent", "updated", "within", "last"))
        duration_unit = next((unit for unit in ("hour", "day", "minute") if unit in t), None)
        if freshness_context and duration_unit:
            duration = None
            for index, char in enumerate(t):
                if not char.isdigit():
                    continue
                end = index
                while end < len(t) and t[end].isdigit():
                    end += 1
                digit_end = end
                while end < len(t) and t[end].isspace():
                    end += 1
                unit = next((candidate for candidate in ("hour", "day", "minute") if t.startswith(candidate, end)), None)
                if unit:
                    duration = (int(t[index:digit_end]), unit)
                    break
            hours = 24
            if duration:
                n, unit = duration
                hours = n if unit == "hour" else n * 24 if unit == "day" else max(1, n // 60)
            return {**base, "column": col, "rule": "freshness", "value": hours}

        if "future" in t and ("date" in t or "time" in t or col):
            return {**base, "column": col, "rule": "custom_sql", "name": f"{col}_not_in_future",
                    "sql": f"SELECT COUNT(1) FROM {{table}} WHERE {col} > CURRENT_TIMESTAMP",
                    "threshold": 0, "description": f"{col} must never be in the future"}

        accepted_marker = t.find("one of")
        marker_end = accepted_marker
        if accepted_marker < 0:
            accepted_marker = t.find(" in ")
            if accepted_marker >= 0:
                accepted_marker += 1
                marker_end = accepted_marker + len("in")
        if accepted_marker >= 0:
            if marker_end == accepted_marker:
                marker_end = accepted_marker + len("one of")
            values_text = t[marker_end:]
            values_text = values_text.strip(" ([")
            values_text = values_text.rstrip(")]")
            values = [v.strip(" '\"") for v in values_text.split(",") if v.strip(" '\"")]
            if values:
                pattern = "^(" + "|".join(re.escape(v) for v in values) + ")$"
                return {**base, "column": col, "rule": "regex", "value": pattern}

    # No structure recognized — emit a custom SQL scaffold the user can edit
    return {**base, "column": col or (columns[0] if columns else ""), "rule": "custom_sql",
            "name": "custom_assertion", "confidence": 0.3,
            "sql": f"SELECT COUNT(1) FROM {table_name or '{table}'} WHERE /* condition that counts BAD rows for: {text} */ 1=0",
            "threshold": 0, "description": text}


def compile_nl_rule_ai(text: str, columns: List[str], table_name: str = "",
                       provider: Optional[str] = None, target_side: str = "Source") -> Dict[str, Any]:
    """AT3: LLM-first NL→rule compilation with deterministic fallback."""
    try:
        from app.agents.crew import ETLAgentCrew
        raw = ETLAgentCrew().compile_nl_rule(text, columns, table_name, provider)
        parsed = json.loads(re.search(r"\{.*\}", str(raw), re.DOTALL).group(0))
        if isinstance(parsed, dict) and parsed.get("rule") in (
                "not_null", "unique", "min_value", "max_value", "regex", "freshness", "custom_sql"):
            parsed.setdefault("target", target_side)
            parsed.setdefault("reason", f'Compiled from: "{text}"')
            parsed["source"] = "llm"
            return {"rule": parsed, "engine": "llm"}
    except Exception:
        pass
    return {"rule": compile_nl_rule_deterministic(text, columns, table_name, target_side),
            "engine": "deterministic"}


# --------------------------------------------------------------------------- #
# AT4: dbt schema.yml test generation                                         #
# --------------------------------------------------------------------------- #

def generate_dbt_tests(profile: Dict[str, Any]) -> str:
    """Emit a dbt schema.yml models block with tests derived from the profile."""
    table = profile.get("table", "model")
    model_name = re.sub(r"\W+", "_", str(table)).strip("_").lower()
    lines = [
        "version: 2",
        "",
        "models:",
        f"  - name: {model_name}",
        f'    description: "Auto-generated by Dequa AI Data Testing from a profile of {profile.get("sampled_rows", 0)} sampled rows."',
        "    columns:",
    ]
    for col in profile.get("columns", []):
        name = col["name"]
        tests: List[str] = []
        if col.get("null_count", 0) == 0 and profile.get("sampled_rows", 0) >= 50:
            tests.append("not_null")
        if col.get("is_unique"):
            tests.append("unique")

        lines.append(f"      - name: {name}")
        desc_bits = [col.get("inferred_type", "string")]
        if col.get("semantic_type"):
            desc_bits.append(f"semantic: {col['semantic_type']}")
        lines.append(f'        description: "{", ".join(desc_bits)}"')

        accepted = None
        if col.get("is_low_cardinality") and col.get("top_values"):
            vals = [str(v["value"]) for v in col["top_values"]]
            if len(vals) <= 10:
                accepted = vals

        if tests or accepted or col.get("inferred_type") == "numeric":
            lines.append("        tests:")
            for tst in tests:
                lines.append(f"          - {tst}")
            if accepted:
                lines.append("          - accepted_values:")
                lines.append("              values: [" + ", ".join(f'"{v}"' for v in accepted) + "]")
            if col.get("inferred_type") == "numeric" and "min" in col:
                lines.append("          - dbt_utils.accepted_range:")
                lines.append(f"              min_value: {col['min']}")
                lines.append(f"              max_value: {round(col['max'] + abs(col['max']) * 0.1, 4)}")
                lines.append('              config: {severity: warn}')
    return "\n".join(lines) + "\n"


# --------------------------------------------------------------------------- #
# AT5: SLA data contract YAML drafting                                        #
# --------------------------------------------------------------------------- #

def draft_contract_yaml(profile: Dict[str, Any], pipeline_name: str = "") -> str:
    """Draft a Pipeline.contract_yaml data contract from the profile."""
    table = profile.get("table", "table")
    lines = [
        "# Dequa Data Quality SLA Contract — drafted by AI Data Testing (Phase 10)",
        "# Review thresholds before enabling enforcement.",
        f"contract:",
        f"  name: {pipeline_name or table}-contract",
        f"  dataset: {table}",
        f"  version: 1",
        f"  sla:",
        f"    freshness_hours: 24",
        f"    max_row_count_drop_percent: 20",
        f"  required_columns:",
    ]
    for col in profile.get("columns", []):
        lines.append(f"    - name: {col['name']}")
        lines.append(f"      type: {col.get('inferred_type', 'string')}")
        if col.get("null_count", 0) == 0 and profile.get("sampled_rows", 0) >= 50:
            lines.append(f"      nullable: false")
        else:
            lines.append(f"      nullable: true")
            lines.append(f"      max_null_percent: {min(100, math_ceil_pct(col.get('null_percent', 0)))}")
        if col.get("is_unique"):
            lines.append(f"      unique: true")
        if col.get("semantic_type"):
            lines.append(f"      format: {col['semantic_type']}")
        if col.get("inferred_type") == "numeric" and "min" in col:
            lines.append(f"      range: [{col['min']}, {round(col['max'] + abs(col['max']) * 0.1, 4)}]")
    return "\n".join(lines) + "\n"


def math_ceil_pct(pct: float) -> int:
    """Round an observed null % up to the next 5% band for contract headroom."""
    import math
    return int(min(100, math.ceil(max(pct, 0.5) / 5.0) * 5))


# --------------------------------------------------------------------------- #
# AT11: Synthetic edge-case test data generation                              #
# --------------------------------------------------------------------------- #

EDGE_STRINGS = [
    "", " ", "  leading and trailing  ", "NULL", "N/A", "None", "-",
    "O'Brien; DROP TABLE--", "très_höße_ünïcode", "日本語テキスト", "emoji 🎉 value",
    "a" * 255,
]
EDGE_DATES = ["2024-02-29", "1970-01-01", "2099-12-31", "2000-02-29", "1900-01-01"]


def generate_synthetic_rows(profile: Dict[str, Any], row_count: int = 25,
                            seed: Optional[int] = 42) -> Dict[str, Any]:
    """
    Generate boundary/edge-case rows from a table profile: numeric extremes,
    nulls, max-length and unicode strings, leap days — the rows most likely to
    break a pipeline before production data does.
    """
    rng = random.Random(seed)
    cols = profile.get("columns", [])
    rows: List[Dict[str, Any]] = []

    for i in range(row_count):
        row: Dict[str, Any] = {}
        for col in cols:
            name = col["name"]
            kind = col.get("inferred_type", "string")
            sem = col.get("semantic_type")
            roll = rng.random()

            if col.get("is_unique") or sem == "identifier":
                row[name] = 900000 + i  # keep keys unique but obviously synthetic
            elif roll < 0.12 and col.get("null_percent", 0) >= 0:
                row[name] = None
            elif kind == "numeric":
                cmin, cmax = col.get("min", 0), col.get("max", 100)
                choice = rng.choice(["min", "max", "below", "above", "zero", "negative", "huge", "tiny_frac", "normal"])
                row[name] = {
                    "min": cmin, "max": cmax,
                    "below": round(cmin - abs(cmin) * 0.5 - 1, 4),
                    "above": round(cmax + abs(cmax) * 0.5 + 1, 4),
                    "zero": 0, "negative": -abs(cmax or 1),
                    "huge": 9.99e15, "tiny_frac": 0.000001,
                    "normal": round(rng.uniform(cmin, cmax), 4) if cmax > cmin else cmin,
                }[choice]
            elif sem == "date" or "date" in name.lower() or "time" in name.lower():
                row[name] = rng.choice(EDGE_DATES)
            elif sem == "email":
                row[name] = rng.choice(["edge+tag@example.com", "UPPER@EXAMPLE.COM", "no-at-sign.example.com",
                                        "unicode-ü@example.com", "x@y.z"])
            elif sem == "phone":
                row[name] = rng.choice(["+1 (555) 000-0000", "5550000000", "+44 20 7946 0958", "000"])
            elif col.get("is_low_cardinality") and col.get("top_values"):
                known = [v["value"] for v in col["top_values"]]
                row[name] = rng.choice(known + ["__UNKNOWN_CATEGORY__"])
            else:
                row[name] = rng.choice(EDGE_STRINGS)
        rows.append(row)

    col_names = [c["name"] for c in cols]
    csv_lines = [",".join(col_names)]
    for r in rows:
        csv_lines.append(",".join(_csv_cell(r.get(c)) for c in col_names))

    table = profile.get("table", "my_table")
    inserts = []
    for r in rows:
        vals = ", ".join(_sql_literal(r.get(c)) for c in col_names)
        inserts.append(f"INSERT INTO {table} ({', '.join(col_names)}) VALUES ({vals});")

    return {
        "table": table,
        "row_count": len(rows),
        "rows": rows,
        "csv": "\n".join(csv_lines),
        "insert_sql": "\n".join(inserts),
    }


def _csv_cell(v: Any) -> str:
    if v is None:
        return ""
    s = str(v)
    if any(ch in s for ch in ',"\n'):
        return '"' + s.replace('"', '""') + '"'
    return s


def _sql_literal(v: Any) -> str:
    if v is None:
        return "NULL"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"
