import re
import json
import logging
from typing import List, Dict, Any, Tuple, Optional
from sqlalchemy.orm import Session

try:
    from crewai import Crew, Process, Agent, Task
    HAS_CREWAI = True
except ImportError:
    Crew = Process = Agent = Task = None
    HAS_CREWAI = False

from app.database import models
from app.core.config import settings
from app.services.schema_extractor import fetch_tables, fetch_columns
from app.agents.agents import get_llm
from app.services.llm_client import resolve_tenant_llm_config, call_llm

logger = logging.getLogger(__name__)

def clean_token(token: str) -> str:
    return token.strip(".,;:()[]{}'\"`").lower()

def extract_potential_columns(text: str) -> List[str]:
    """Helper to extract comma-separated or space-separated column names, including hashtags."""
    cols = []
    # 1. Direct hashtags (#col)
    hash_matches = re.findall(r"#([a-zA-Z0-9_\-]+)", text)
    for h in hash_matches:
        h_clean = clean_token(h)
        if h_clean and h_clean not in cols:
            cols.append(h_clean)

    # 2. Key/column phrases
    matches = re.findall(r"(?:primary\s+keys?|composite\s+keys?|joining\s+on|join\s+on|keys?|columns?|compare|checking)\s*(?:as|is|are|:)?\s*([#a-zA-Z0-9_, ]+)", text, re.IGNORECASE)
    if matches:
        for match in matches:
            for part in re.split(r"[\s,]+", match):
                part_clean = clean_token(part)
                if part_clean and part_clean not in {"and", "on", "or", "in", "to", "the", "table", "connection", "as", "is", "are"}:
                    if part_clean not in cols:
                        cols.append(part_clean)
    return list(dict.fromkeys(cols))

def extract_tables_from_prompt(prompt: str, connections: List[models.DataConnection]) -> Tuple[Optional[str], Optional[str], Optional[int], Optional[int]]:
    prompt_lower = prompt.lower()

    # 1. Try to fetch all known tables from the actual connections
    known_tables = []
    for conn in connections:
        try:
            tbls = fetch_tables(conn.db_type, conn.connection_details)
            for t in tbls:
                known_tables.append((t, conn.id))
        except Exception as exc:
            print(f"[NLP] Failed to fetch tables from connection {conn.id}: {exc}")

    # Search for known tables in prompt (case-insensitive)
    matched = []
    for t, conn_id in known_tables:
        if re.search(r'\b' + re.escape(t) + r'\b', prompt, re.IGNORECASE):
            matched.append((t, conn_id))

    # Deduplicate while preserving order of matching in prompt
    matched_ordered = []
    seen = set()
    for t, conn_id in matched:
        pos = prompt_lower.find(t.lower())
        if t not in seen:
            matched_ordered.append((pos, t, conn_id))
            seen.add(t)
    matched_ordered.sort(key=lambda x: x[0])

    if len(matched_ordered) >= 2:
        return matched_ordered[0][1], matched_ordered[1][1], matched_ordered[0][2], matched_ordered[1][2]
    elif len(matched_ordered) == 1:
        return matched_ordered[0][1], matched_ordered[0][1], matched_ordered[0][2], matched_ordered[0][2]

    # 2. Heuristics fallback if no known tables matched
    table_match = re.search(r'\btables?\b\s+([a-zA-Z0-9_-]+)(?:\s+(?:and|&)\s+([a-zA-Z0-9_-]+))?', prompt, re.IGNORECASE)
    if table_match:
        t1 = table_match.group(1)
        t2 = table_match.group(2)
        if t1 and t2:
            return t1, t2, None, None
        elif t1:
            return t1, t1, None, None

    # Alternative heuristic: find words containing underscores or uppercase or word length > 4
    exclude_words = {"sqlite", "postgres", "postgresql", "oracle", "snowflake", "mysql", "databricks", "dbt", "table", "tables", "pipeline", "validation"}
    words = [clean_token(w) for w in prompt.split()]
    candidates = []
    for w in words:
        if not w:
            continue
        if w in exclude_words:
            continue
        if "_" in w or len(w) > 4:
            if w not in candidates:
                candidates.append(w)

    table_candidates = [c for c in candidates if c not in {"id", "amount", "date", "status", "email", "customer_id"}]

    final_candidates = []
    for c in table_candidates:
        orig_match = re.search(r'\b' + re.escape(c) + r'\b', prompt, re.IGNORECASE)
        if orig_match:
            final_candidates.append(orig_match.group(0))
        else:
            final_candidates.append(c)

    if len(final_candidates) >= 2:
        return final_candidates[0], final_candidates[1], None, None
    elif len(final_candidates) == 1:
        return final_candidates[0], final_candidates[0], None, None

    return "BRONZE_SALES", "GOLD_SALES_AGG", None, None

_ENGINE_WORDS = {
    "sqlite", "postgres", "postgresql", "snowflake", "bigquery", "databricks",
    "mysql", "redshift", "oracle", "clickhouse", "cockroachdb", "dbt", "mssql",
    "duckdb", "aurora", "athena", "trino", "elasticsearch", "mongodb",
}

def resolve_connection_ref(connections: List[models.DataConnection], ref: str) -> Optional[models.DataConnection]:
    """Resolve a database reference ('SQLite Bronze Source', '@postgres', ...) to a registered connection."""
    ref_l = ref.lower().strip().lstrip("@")
    tokens = ref_l.split()
    while tokens and tokens[0] in _ENGINE_WORDS:
        tokens = tokens[1:]
    core_ref = " ".join(tokens)

    for c in connections:
        cname = c.name.lower()
        ctype = c.db_type.lower()
        if ref_l == cname or ref_l == ctype:
            return c
        if core_ref and (core_ref in cname or core_ref in ctype):
            return c
    return None

def extract_at_references(prompt: str) -> List[Tuple[str, Optional[str]]]:
    """
    Extracts database and table references from @ mentions in prompt.
    Matches:
      @db.schema.table -> (db, 'schema.table')
      @db.table        -> (db, 'table')
      @db              -> (db, None)
      @"db name".schema.table -> ('db name', 'schema.table')
      @"db name"."schema.table" -> ('db name', 'schema.table')
    """
    pattern = r'@(?:\"([^\"]+)\"|([a-zA-Z0-9_\-]+))(?:\.((?:\"[^\"]+\"|[a-zA-Z0-9_\-]+)(?:\.(?:\"[^\"]+\"|[a-zA-Z0-9_\-]+))*))?'
    raw_matches = re.findall(pattern, prompt)
    results = []
    for m in raw_matches:
        db_part = m[0] or m[1]
        tbl_part = m[2].replace('"', '').strip() if m[2] else None
        results.append((db_part, tbl_part))
    return results

def run_rule_based_nlp(prompt: str, connections: List[models.DataConnection]) -> Dict[str, Any]:
    """
    Local rule-based heuristic parser to translate natural language into pipeline fields,
    with strict validation against live database connections, tables, and column schemas.
    """
    from app.services.schema_extractor import fetch_columns_with_types
    prompt_lower = prompt.lower()

    # 1. Parse @db.table, @db.schema.table, or @db
    at_matches = extract_at_references(prompt)

    specified_db = None
    specified_table = None
    target_db = None
    target_table = None
    if at_matches:
        specified_db = at_matches[0][0]
        specified_table = at_matches[0][1] if at_matches[0][1] else None
    if len(at_matches) > 1:
        target_db = at_matches[1][0]
        target_table = at_matches[1][1] if at_matches[1][1] else None

    if not specified_table:
        tbl_match = re.search(r"(?:table\s+|audit\s+on\s+)([\w\-]+(?:\.[\w\-]+)*)", prompt, re.IGNORECASE)
        if tbl_match and tbl_match.group(1).lower() not in {"the", "a", "single", "audit"}:
            specified_table = tbl_match.group(1)

    # Natural-language "from <db> to <db>" / "source ... target ..." cross-connection phrasing
    if not specified_db or not target_db:
        prompt_limited = prompt[:2000]
        prompt_lower_limited = prompt_limited.lower()
        explicit_from_to = None
        from_index = prompt_lower_limited.find(" from ")
        if from_index >= 0:
            from_after = prompt_limited[from_index + len(" from "):]
            to_index = from_after.lower().find(" to ")
            if to_index >= 0:
                explicit_from_to = (
                    from_after[:to_index].strip(),
                    from_after[to_index + len(" to "):].strip(),
                )
        explicit_source_target = None
        if explicit_from_to is None:
            source_index = prompt_lower_limited.find(" source ")
            if source_index >= 0:
                source_after = prompt_limited[source_index + len(" source "):]
                target_index = source_after.lower().find(" target ")
                if target_index >= 0:
                    explicit_source_target = (
                        source_after[:target_index].strip(),
                        source_after[target_index + len(" target "):].strip(),
                    )
        if explicit_from_to:
            if not specified_db:
                specified_db = explicit_from_to[0]
            if not target_db:
                target_db = explicit_from_to[1]
        elif explicit_source_target:
            if not specified_db:
                specified_db = explicit_source_target[0]
            if not target_db:
                target_db = explicit_source_target[1]
        for stop_word in (" for ", " with ", " on ", " using ", " where ", ",", "."):
            if specified_db:
                stop_index = specified_db.lower().find(stop_word)
                if stop_index >= 0:
                    specified_db = specified_db[:stop_index].strip()
            if target_db:
                stop_index = target_db.lower().find(stop_word)
                if stop_index >= 0:
                    target_db = target_db[:stop_index].strip()

        prompt_lower_for_refs = prompt_lower
        source_marker = prompt_lower_for_refs.find("source ")
        if source_marker < 0 or (source_marker > 0 and prompt_lower_for_refs[source_marker - 1].isalnum()):
            source_marker = prompt_lower_for_refs.find("from ")
        if source_marker > 0 and prompt_lower_for_refs[source_marker - 1] not in " \t":
            source_marker = -1
        if source_marker >= 0:
            remainder = prompt[source_marker:].strip()
            if remainder.lower().startswith(("source ", "from ")):
                remainder = remainder.split(" ", 1)[1].strip()
            if remainder.lower().startswith("the "):
                remainder = remainder[4:].strip()
            separator = -1
            separator_label = ""
            for candidate in (" to ", " target "):
                candidate_index = remainder.lower().find(candidate)
                if candidate_index >= 0 and (separator < 0 or candidate_index < separator):
                    separator = candidate_index
                    separator_label = candidate
            if separator >= 0 and not (specified_db and target_db):
                source_ref = remainder[:separator].strip()
                target_remainder = remainder[separator + len(separator_label):].strip()
                if target_remainder.lower().startswith("the "):
                    target_remainder = target_remainder[4:].strip()
                target_ref = target_remainder
                for stop_word in (" for ", " with ", " on ", " using ", " where ", ",", "."):
                    stop_index = target_ref.lower().find(stop_word)
                    if stop_index >= 0:
                        target_ref = target_ref[:stop_index]
                if not specified_db:
                    specified_db = source_ref
                if not target_db:
                    target_db = target_ref.strip()

    # "table A and B" phrasing -> second table is the comparison target
    if not target_table:
        pair_match = re.search(r"\btables?\s+([\w\-]+(?:\.[\w\-]+)*)\s+(?:and|&)\s+([\w\-]+(?:\.[\w\-]+)*)", prompt, re.IGNORECASE)
        if pair_match:
            if not specified_table:
                specified_table = pair_match.group(1)
            target_table = pair_match.group(2)

    # Match Connection
    matched_conn = None
    if specified_db:
        matched_conn = resolve_connection_ref(connections, specified_db)
        if not matched_conn:
            return {
                "is_valid": False,
                "error": f"Database connection '@{specified_db}' was not found in your registered data connections.",
                "available_connections": [c.name for c in connections]
            }
    else:
        # Check text matches for connection names or types
        for c in connections:
            if c.name.lower() in prompt_lower or c.db_type.lower() in prompt_lower:
                matched_conn = c
                break
        if not matched_conn and connections:
            matched_conn = connections[0]

    if not matched_conn:
        return {
            "is_valid": False,
            "error": "No database connections available. Please connect a database first.",
            "available_connections": []
        }

    # Match Table in Connection
    conn_tables = []
    try:
        conn_tables = fetch_tables(matched_conn.db_type, matched_conn.connection_details)
    except Exception as e:
        return {"is_valid": False, "error": f"Failed to connect to '{matched_conn.name}': {e}"}

    resolved_table = None
    if specified_table:
        s_tbl = specified_table.strip(' "\'').lower()
        s_parts = s_tbl.split('.')
        clean_s_tbl = s_parts[-1]
        req_schema = s_parts[0] if len(s_parts) > 1 else None

        # 1. Exact match against full table name
        for t in conn_tables:
            if t.lower() == s_tbl:
                resolved_table = t
                break

        # 2. Match table name with or without schema qualification
        if not resolved_table:
            for t in conn_tables:
                t_lower = t.lower()
                t_parts = t_lower.split('.')
                clean_t = t_parts[-1]
                t_schema = t_parts[0] if len(t_parts) > 1 else None
                if clean_t == clean_s_tbl:
                    if req_schema and t_schema:
                        if t_schema == req_schema:
                            resolved_table = t
                            break
                    else:
                        resolved_table = t
                        break

        # 3. Suffix / Substring match (e.g. orders -> public.raw_orders)
        if not resolved_table:
            candidates = [
                t for t in conn_tables
                if clean_s_tbl in t.split('.')[-1].lower() or s_tbl in t.lower()
            ]
            if candidates:
                raw_cands = [c for c in candidates if 'raw_' in c]
                resolved_table = raw_cands[0] if raw_cands else candidates[0]

        if not resolved_table:
            return {
                "is_valid": False,
                "error": f"Table '{specified_table}' does not exist in database '{matched_conn.name}'.",
                "available_tables": conn_tables[:10]
            }
    else:
        resolved_table = conn_tables[0] if conn_tables else "raw_orders"

    # Fetch Real Columns
    cols_meta = []
    try:
        cols_meta = fetch_columns_with_types(matched_conn.db_type, matched_conn.connection_details, resolved_table)
    except Exception as exc:
        logger.warning(f"Could not fetch columns for {resolved_table}: {exc}")
    real_cols_map = {c['name'].lower(): c['name'] for c in cols_meta}

    # Validate Primary Keys
    key_columns = []
    pk_match = re.search(r"(?:primary\s+keys?|composite\s+keys?|join\s+keys?|keys?)\s*(?:as|is|are|:)?\s*([#a-zA-Z0-9_,\s]+)", prompt, re.IGNORECASE)
    if pk_match:
        parts = re.split(r"(?:\band\b|[,\s+]+)", pk_match.group(1))
        for p in parts:
            p_clean = p.strip().lstrip('#').lower()
            if p_clean and p_clean not in {"the", "and", "as", "is", "are", "with", "table", "columns", "column", "key", "keys", "to", "for"}:
                if real_cols_map and p_clean not in real_cols_map:
                    return {
                        "is_valid": False,
                        "error": f"Primary key column '#{p_clean}' does not exist in table '{resolved_table}'.",
                        "available_columns": list(real_cols_map.values())
                    }
                key_columns.append(real_cols_map.get(p_clean, p_clean))

    if not key_columns:
        pk_candidate = [c['name'] for c in cols_meta if c['name'].lower().endswith('_id') or c['name'].lower() == 'id']
        key_columns = [pk_candidate[0]] if pk_candidate else ([cols_meta[0]['name']] if cols_meta else ['id'])

    # Explicit "join on <col>" / "joining on <col>" keys
    join_match = re.search(r"\bjoin(?:ing|s)?\s+on\s+([#a-zA-Z0-9_]+)", prompt, re.IGNORECASE)
    if join_match:
        j_clean = join_match.group(1).lstrip('#').lower()
        if real_cols_map and j_clean not in real_cols_map:
            return {
                "is_valid": False,
                "error": f"Join column '#{j_clean}' does not exist in table '{resolved_table}'.",
                "available_columns": list(real_cols_map.values())
            }
        j_col = real_cols_map.get(j_clean, j_clean)
        if j_col not in key_columns:
            key_columns.append(j_col)

    # Parse Quality Rules
    validation_rules = []

    # 1. Uniqueness on PK
    for k in key_columns:
        validation_rules.append({"column": k, "rule": "unique", "value": ""})

    # 2. Not Null (e.g. Ensure #customer_id is not null)
    not_null_matches = []
    not_null_needle = "is not null"
    search_index = 0
    while True:
        match_index = prompt_lower.find(not_null_needle, search_index)
        if match_index < 0:
            break
        column_end = match_index
        column_start = column_end
        while column_start > 0 and (prompt[column_start - 1].isalnum() or prompt[column_start - 1] in "_#"):
            column_start -= 1
        column = prompt[column_start:column_end].strip().lstrip("#")
        if column:
            not_null_matches.append(column)
        search_index = match_index + len(not_null_needle)
    for col in not_null_matches:
        c_clean = col.strip().lstrip('#').lower()
        if real_cols_map and c_clean not in real_cols_map:
            return {
                "is_valid": False,
                "error": f"Column '#{col}' specified in NOT NULL rule does not exist in table '{resolved_table}'.",
                "available_columns": list(real_cols_map.values())
            }
        col_actual = real_cols_map.get(c_clean, c_clean)
        if not any(r.get("column") == col_actual and r.get("rule") == "not_null" for r in validation_rules):
            validation_rules.append({"column": col_actual, "rule": "not_null", "value": ""})

    # 3. Min Value (e.g. #total_amount has min 0)
    min_matches = []
    min_needle = " has min "
    search_index = 0
    while True:
        match_index = prompt_lower.find(min_needle, search_index)
        if match_index < 0:
            break
        column_start = match_index
        while column_start > 0 and (prompt[column_start - 1].isalnum() or prompt[column_start - 1] in "_#"):
            column_start -= 1
        value_start = match_index + len(min_needle)
        value_end = value_start
        while value_end < len(prompt) and (prompt[value_end].isdigit() or prompt[value_end] == "."):
            value_end += 1
        column = prompt[column_start:match_index].strip().lstrip("#")
        min_value = prompt[value_start:value_end]
        if column and min_value:
            min_matches.append((column, min_value))
        search_index = value_end if value_end > match_index else match_index + len(min_needle)
    for col, min_val in min_matches:
        c_clean = col.strip().lstrip('#').lower()
        if real_cols_map and c_clean not in real_cols_map:
            return {
                "is_valid": False,
                "error": f"Column '#{col}' specified in MIN rule does not exist in table '{resolved_table}'.",
                "available_columns": list(real_cols_map.values())
            }
        col_actual = real_cols_map.get(c_clean, c_clean)
        validation_rules.append({"column": col_actual, "rule": "min_value", "value": min_val})

    # 4. Freshness (e.g. freshness within 2h)
    fresh_value = None
    freshness_index = prompt_lower.find("freshness")
    if freshness_index >= 0:
        value_index = freshness_index + len("freshness")
        while value_index < len(prompt) and prompt[value_index] in " \t<=within":
            value_index += 1
        duration_start = value_index
        while value_index < len(prompt) and prompt[value_index].isdigit():
            value_index += 1
        if value_index > duration_start and value_index < len(prompt) and prompt[value_index].lower() in ("m", "h", "d"):
            fresh_value = prompt[duration_start:value_index + 1]
    if fresh_value:
        date_cols = [c['name'] for c in cols_meta if any(t in str(c.get('data_type','')).upper() for t in ('TIME', 'DATE'))]
        if date_cols:
            validation_rules.append({"column": date_cols[0], "rule": "freshness", "value": fresh_value})

    # Extract Scheduling (Strictly manual unless explicitly mentioned)
    is_scheduled = False
    schedule_interval = None
    if any(k in prompt_lower for k in {"schedule", "every", "cron", "hourly", "daily", "weekly", "monthly"}):
        is_scheduled = True
        schedule_interval = "0 0 * * *"
        if "hourly" in prompt_lower or "every hour" in prompt_lower:
            schedule_interval = "0 * * * *"
        elif "weekly" in prompt_lower:
            schedule_interval = "0 0 * * 1"
        elif "monthly" in prompt_lower:
            schedule_interval = "0 0 1 * *"

    # Comparison Strategy / Validation Mode detection
    has_target = bool(target_table) or ("@" in prompt and len(re.findall(r"@[a-zA-Z0-9_\-]+", prompt)) >= 2)

    comparison_strategy = "full" if has_target else "single"
    if any(k in prompt_lower for k in {"row count only", "rowcount only", "count only", "row count check", "quick count", "row count"}):
        comparison_strategy = "row_count_only"
    elif any(k in prompt_lower for k in {"schema only", "schema validation only", "schema drift only", "structure only", "schema validation", "schema drift"}):
        comparison_strategy = "schema_only"
    elif any(k in prompt_lower for k in {"aggregate only", "aggregates only", "aggregate comparison", "aggregate profiler", "aggregates"}):
        comparison_strategy = "aggregate_only"
    elif any(k in prompt_lower for k in {"full row diff", "row diff only", "row-level diff"}):
        comparison_strategy = "full_row_diff"
    elif any(k in prompt_lower for k in {"full comparison", "full reconcile", "full reconciliation", "full data comparison"}):
        comparison_strategy = "full"
    elif not has_target:
        comparison_strategy = "single"

    validation_mode = "single" if comparison_strategy == "single" else "cross"

    # Resolve the second (target) connection + table for comparison scenarios.
    target_conn_id = matched_conn.id
    target_table_resolved = resolved_table
    if validation_mode == "cross" and target_db:
        target_conn = resolve_connection_ref(connections, target_db)
        if target_conn is None:
            return {
                "is_valid": False,
                "error": f"Database connection '@{target_db}' was not found in your registered data connections.",
                "available_connections": [c.name for c in connections]
            }
        target_conn_id = target_conn.id

        if target_table:
            tgt_conn_tables = []
            try:
                tgt_conn_tables = fetch_tables(target_conn.db_type, target_conn.connection_details)
            except Exception as exc:
                return {"is_valid": False, "error": f"Failed to connect to '{target_conn.name}': {exc}"}

            s_tbl = target_table.strip(' "\'').lower()
            s_parts = s_tbl.split('.')
            clean_s_tbl = s_parts[-1]
            req_schema = s_parts[0] if len(s_parts) > 1 else None

            # 1. Exact match against full table name
            for t in tgt_conn_tables:
                if t.lower() == s_tbl:
                    target_table_resolved = t
                    break

            # 2. Match table name with or without schema qualification
            if not target_table_resolved or target_table_resolved == resolved_table:
                for t in tgt_conn_tables:
                    t_lower = t.lower()
                    t_parts = t_lower.split('.')
                    clean_t = t_parts[-1]
                    t_schema = t_parts[0] if len(t_parts) > 1 else None
                    if clean_t == clean_s_tbl and t != resolved_table:
                        if req_schema and t_schema:
                            if t_schema == req_schema:
                                target_table_resolved = t
                                break
                        else:
                            target_table_resolved = t
                            break

            # 3. Suffix / Substring match
            if not target_table_resolved or target_table_resolved == resolved_table:
                cands = [
                    t for t in tgt_conn_tables
                    if (clean_s_tbl in t.split('.')[-1].lower() or s_tbl in t.lower()) and t != resolved_table
                ]
                target_table_resolved = cands[0] if cands else None
            if not target_table_resolved:
                return {
                    "is_valid": False,
                    "error": f"Table '{target_table}' does not exist in database '{target_conn.name}'.",
                    "available_tables": tgt_conn_tables[:10]
                }

        if target_table_resolved == resolved_table and matched_conn.id == target_conn_id:
            validation_mode = "single"
            comparison_strategy = "single"

    strategy_title_prefix = {
        "single": "Data Quality Audit",
        "full": "Full Reconciliation",
        "row_count_only": "Row Count Audit",
        "schema_only": "Schema Validation",
        "aggregate_only": "Aggregate Profiler",
        "full_row_diff": "Full Row Diff"
    }.get(comparison_strategy, "Reconciliation")

    target_conn = next((c for c in connections if c.id == target_conn_id), matched_conn)
    src_short = resolved_table
    tgt_short = target_table_resolved.split('.')[-1]
    name = f"{strategy_title_prefix} — {src_short} ({'+'.join(key_columns)})" if validation_mode == "single" else f"{strategy_title_prefix} — {src_short} vs {tgt_short}"

    # Incremental / watermark detection (delta, incremental, CDC, watermark)
    is_incremental = any(k in prompt_lower for k in ("incremental", "delta", "cdc", "watermark"))
    watermark_column = None
    if is_incremental:
        watermark_column_name = None
        watermark_index = prompt_lower.find("watermark")
        if watermark_index >= 0:
            column_index = watermark_index + len("watermark")
            while column_index < len(prompt):
                while column_index < len(prompt) and prompt[column_index].isspace():
                    column_index += 1
                if prompt_lower.startswith("column ", column_index):
                    column_index += len("column ")
                    continue
                if prompt_lower.startswith("on ", column_index):
                    column_index += len("on ")
                    continue
                if prompt[column_index] == ":":
                    column_index += 1
                    continue
                break
            column_end = column_index
            while column_end < len(prompt) and (prompt[column_end].isalnum() or prompt[column_end] == "_"):
                column_end += 1
            watermark_column_name = prompt[column_index:column_end]
        if watermark_column_name and real_cols_map and watermark_column_name.lower() in real_cols_map:
            watermark_column = real_cols_map[watermark_column_name.lower()]
        else:
            date_cols = [c['name'] for c in cols_meta if any(t in str(c.get('data_type', '')).upper() for t in ('TIME', 'DATE'))]
            if date_cols:
                watermark_column = date_cols[0]

    return {
        "is_valid": True,
        "name": name,
        "description": f"Automated {strategy_title_prefix.lower()} for {resolved_table} on {matched_conn.name}",
        "source_conn_id": matched_conn.id,
        "target_conn_id": target_conn_id,
        "source_table": resolved_table,
        "target_table": target_table_resolved,
        "key_columns": key_columns,
        "compare_columns": [c['name'] for c in cols_meta if c['name'] not in key_columns],
        "is_scheduled": is_scheduled,
        "schedule_interval": schedule_interval if is_scheduled else None,
        "validation_rules": validation_rules,
        "is_incremental": is_incremental,
        "watermark_column": watermark_column,
        "checksum_mode": False,
        "validation_mode": validation_mode,
        "comparison_strategy": comparison_strategy
    }

def suggest_pipeline_from_nlp(
    db: Session,
    tenant_id: int,
    prompt: str,
    provider: Optional[str] = None
) -> Dict[str, Any]:
    """
    Parses a natural language prompt to suggest pipeline configurations.
    Uses rule-based heuristics as the base and tries CrewAI LLM as an upgrade if enabled.
    """
    connections = db.query(models.DataConnection).filter(
        models.DataConnection.tenant_id == tenant_id,
        models.DataConnection.is_deleted == False
    ).all()

    rule_suggestion = run_rule_based_nlp(prompt, connections)
    if rule_suggestion.get("is_valid") is False:
        logger.info(f"Schema validation failed in rule_based_nlp: {rule_suggestion.get('error')}")
        return rule_suggestion

    # Resolve tenant's active LLM configuration (default or requested)
    llm_provider, api_key, model_name, custom_url = resolve_tenant_llm_config(db, tenant_id, provider)
    if not llm_provider or llm_provider.lower() == "none":
        logger.info("Using local rule-based parsing for NLP Pipeline creation (LLM unconfigured).")
        return rule_suggestion

    try:
        logger.info(f"Triggering CrewAI NLP Pipeline Creation (Provider: {llm_provider})...")

        conn_metadata = []
        for conn in connections:
            conn_metadata.append({
                "id": conn.id,
                "name": conn.name,
                "db_type": conn.db_type
            })

        model = get_llm(llm_provider, api_key, model_name, custom_url)

        nlp_agent = Agent(
            role="ETL Pipeline Architect",
            goal="Translate natural language prompts into structured ETL validation pipeline configuration JSON objects.",
            backstory=(
                "You are an expert ETL architect. You analyze the user's intent, identify the source and target "
                "connections that match the request, extract table names, primary/join keys, compared columns, "
                "schedules, and validation rules."
            ),
            verbose=False,
            allow_delegation=False,
            llm=model
        )

        nlp_task = Task(
            description=(
                f"Translate the user's natural language request into a structured pipeline configuration.\n\n"
                f"User Prompt: '{prompt}'\n\n"
                f"Available Connections:\n{json.dumps(conn_metadata, indent=2)}\n\n"
                "Task instructions:\n"
                "1. Select the source and target connection IDs that best match the database types or names in the prompt.\n"
                "2. Extract the source and target table names mentioned.\n"
                "3. Extract the join keys and columns to compare. Ensure they are arrays of strings.\n"
                "4. Identify any validation rules requested (e.g. row count mismatch check, null check, uniqueness).\n"
                "5. Determine if scheduling was explicitly requested. If the user prompt did NOT explicitly ask or mention a recurring schedule/frequency/cron, set \"is_scheduled\": false and \"schedule_interval\": null.\n"
                "6. Suggest a concise, descriptive name and brief description.\n\n"
                "Output your response strictly as a raw JSON object with NO surrounding chat or markdown code block delimiters. "
                "Format requirement:\n"
                "{\n"
                "  \"name\": \"Pipeline Name\",\n"
                "  \"description\": \"Pipeline Description\",\n"
                "  \"source_conn_id\": 1,\n"
                "  \"target_conn_id\": 2,\n"
                "  \"source_table\": \"BRONZE_TABLE\",\n"
                "  \"target_table\": \"GOLD_TABLE\",\n"
                "  \"key_columns\": [\"id\"],\n"
                "  \"compare_columns\": [\"col1\", \"col2\"],\n"
                "  \"is_scheduled\": false,\n"
                "  \"schedule_interval\": null,\n"
                "  \"validation_rules\": [\n"
                "    {\"rule_type\": \"row_count\", \"threshold\": 0.0},\n"
                "    {\"rule_type\": \"not_null\", \"columns\": [\"id\"]}\n"
                "  ],\n"
                "  \"is_incremental\": false,\n"
                "  \"watermark_column\": null,\n"
                "  \"checksum_mode\": false\n"
                "}"
            ),
            expected_output="A raw JSON object matching the requested pipeline configuration format.",
            agent=nlp_agent
        )

        crew = Crew(
            agents=[nlp_agent],
            tasks=[nlp_task],
            process=Process.sequential,
            verbose=False
        )

        raw_result = crew.kickoff()
        result_str = str(raw_result).strip()

        if result_str.startswith("```"):
            lines = result_str.split("\n")
            if lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].startswith("```"):
                lines = lines[:-1]
            result_str = "\n".join(lines).strip()

        llm_suggestion = json.loads(result_str)

        if isinstance(llm_suggestion, dict):
            valid_ids = {conn.id for conn in connections}
            src_id = llm_suggestion.get("source_conn_id")
            tgt_id = llm_suggestion.get("target_conn_id")

            if src_id not in valid_ids and connections:
                llm_suggestion["source_conn_id"] = connections[0].id
            if tgt_id not in valid_ids and connections:
                llm_suggestion["target_conn_id"] = connections[0].id

            logger.info("Successfully parsed pipeline suggestions using LLM.")
            return llm_suggestion

    except Exception as e:
        logger.warning(f"CrewAI NLP Pipeline Suggestion failed ({e}). Falling back to local rules.", exc_info=True)

    return rule_suggestion


def diagnose_root_cause(db: Session, job_id: int, provider: Optional[str] = None) -> str:
    """
    E19: Automated Root Cause Analysis.
    Extracts lineage, changes, and anomalies, then runs an AI diagnostic via LLM.
    """
    job = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_id).first()
    if not job:
        raise ValueError("Job not found")

    pipeline = job.pipeline
    tenant_id = job.tenant_id

    anomalies = [r.metric_name + ": " + (r.source_value or "") + " vs " + (r.target_value or "")
                 for r in job.results if r.is_anomaly]

    audit_logs = db.query(models.PipelineAuditLog).filter(
        models.PipelineAuditLog.pipeline_id == pipeline.id
    ).order_by(models.PipelineAuditLog.created_at.desc()).limit(5).all()
    change_history = []
    for log in audit_logs:
        change_history.append(f"[{log.created_at}] Action: {log.action} by {log.changed_by}. Changes: {log.changes}")

    lineage_context = []
    if pipeline.parent_pipeline_id:
        parent = db.query(models.Pipeline).filter(models.Pipeline.id == pipeline.parent_pipeline_id).first()
        if parent:
            lineage_context.append(f"Parent Pipeline: {parent.name} (ID: {parent.id})")
    children = db.query(models.Pipeline).filter(models.Pipeline.parent_pipeline_id == pipeline.id).all()
    for child in children:
        lineage_context.append(f"Child Pipeline: {child.name} (ID: {child.id})")

    context_prompt = (
        f"Pipeline Name: {pipeline.name}\n"
        f"Source Table: {pipeline.source_table}\n"
        f"Target Table: {pipeline.target_table}\n"
        f"Lineage: {', '.join(lineage_context) if lineage_context else 'No linked parent/child pipelines'}\n"
        f"Recent Changes (Audit Log):\n" + "\n".join(change_history) + "\n"
        f"Validation Anomalies:\n" + "\n".join(f"- {a}" for a in anomalies)
    )

    # Resolve tenant's active LLM configuration (default or requested)
    llm_provider, api_key, model_name, custom_url = resolve_tenant_llm_config(db, tenant_id, provider)
    if not llm_provider or llm_provider.lower() == "none":
        return f"### AI Diagnostic Report (Fallback)\n\nAnomalies:\n" + "\n".join(f"- {a}" for a in anomalies) + f"\n\nLineage Context:\n{context_prompt}"

    try:
        if HAS_CREWAI and Agent and Task:
            model = get_llm(llm_provider, api_key, model_name, custom_url)
            agent = Agent(
                role="ETL Root Cause Analyst",
                goal="Analyze anomalies, lineage pathways, and recent configuration changes to identify the exact cause of ETL validation failure.",
                backstory="You are a senior data engineer specializing in ETL debugging, data drift analysis, and root cause diagnostics.",
                verbose=False,
                allow_delegation=False,
                llm=model
            )
            task = Task(
                description=(
                    f"Analyze the following ETL validation failure and generate a concise root cause analysis report.\n\n"
                    f"Context Details:\n{context_prompt}\n\n"
                    "Report Structure:\n"
                    "1. Summary of findings\n"
                    "2. Probable root cause (highlighting if configuration changes or upstream/parent pipeline failures contributed)\n"
                    "3. Step-by-step remediation actions"
                ),
                expected_output="A markdown-formatted root cause analysis report.",
                agent=agent
            )
            crew = Crew(
                agents=[agent],
                tasks=[task],
                process=Process.sequential,
                verbose=False
            )
            report = crew.kickoff()
            return str(report)
        else:
            return call_llm(
                provider_key=llm_provider,
                prompt=(
                    f"Analyze the following ETL validation failure and generate a concise root cause analysis report.\n\n"
                    f"Context Details:\n{context_prompt}\n\n"
                    "Report Structure:\n"
                    "1. Summary of findings\n"
                    "2. Probable root cause\n"
                    "3. Step-by-step remediation actions"
                ),
                api_key=api_key,
                model_name=model_name,
                custom_url=custom_url,
                system_prompt="You are a senior data engineer specializing in ETL debugging, data drift analysis, and root cause diagnostics."
            )
    except Exception as e:
        return f"### AI Diagnostic Report (Fallback - Error: {str(e)})\n\nAnomalies:\n" + "\n".join(f"- {a}" for a in anomalies)

