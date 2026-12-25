import re
from app.database.session import SessionLocal
from app.database import models
from app.services.schema_extractor import fetch_tables, fetch_columns_with_types

def clean_col(s: str) -> str:
    return s.strip().lstrip('#').lower()

def parse_nlp_prompt(prompt: str = "Run a single-table audit on @postgres.orders with primary key #order_id. Ensure #customer_id is not null, #total_amount has min 0, and freshness within 2h.", tenant_id: int = 1):
    db = SessionLocal()
    models.Base.metadata.create_all(bind=db.get_bind())
    try:
        connections = db.query(models.DataConnection).filter(
            models.DataConnection.tenant_id == tenant_id,
            models.DataConnection.is_deleted == False
        ).all()
        
        prompt_lower = prompt.lower()
        
        # 1. Parse @db.table, @db.schema.table, or @db
        at_pattern = r'@(?:\"([^\"]+)\"|([a-zA-Z0-9_\-]+))(?:\.((?:\"[^\"]+\"|[a-zA-Z0-9_\-]+)(?:\.(?:\"[^\"]+\"|[a-zA-Z0-9_\-]+))*))?'
        at_raw_matches = re.findall(at_pattern, prompt)
        at_matches = []
        for m in at_raw_matches:
            db_part = m[0] or m[1]
            tbl_part = m[2].replace('"', '').strip() if m[2] else None
            at_matches.append((db_part, tbl_part))
        
        specified_db = None
        specified_table = None
        if at_matches:
            specified_db = at_matches[0][0]
            specified_table = at_matches[0][1] if at_matches[0][1] else None
            
        # Also check explicit "on @db.table" or "table X"
        if not specified_table:
            tbl_match = re.search(r"(?:table\s+|audit\s+on\s+)([\w\-]+(?:\.[\w\-]+)*)", prompt, re.IGNORECASE)
            if tbl_match and tbl_match.group(1).lower() not in {"the", "a", "single", "audit"}:
                specified_table = tbl_match.group(1)

        # Match Connection
        matched_conn = None
        if specified_db:
            s_db = specified_db.lower()
            for c in connections:
                if c.name.lower() == s_db or c.db_type.lower() == s_db or s_db in c.db_type.lower() or s_db in c.name.lower():
                    matched_conn = c
                    break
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
            # Fallback to first available table in conn
            resolved_table = conn_tables[0] if conn_tables else "orders"
            
        # Fetch Real Columns
        cols_meta = fetch_columns_with_types(matched_conn.db_type, matched_conn.connection_details, resolved_table)
        real_cols_map = {c['name'].lower(): c['name'] for c in cols_meta}
        
        # Validate Primary Keys
        key_columns = []
        pk_match = re.search(r"(?:primary\s+keys?|composite\s+keys?|join\s+keys?|keys?)\s*(?:as|is|are|:)?\s*([#a-zA-Z0-9_,\s]+)", prompt, re.IGNORECASE)
        if pk_match:
            parts = re.split(r"(?:\band\b|[,\s+]+)", pk_match.group(1))
            for p in parts:
                p_clean = clean_col(p)
                if p_clean and p_clean not in {"the", "and", "as", "is", "are", "with", "table", "columns", "column", "key", "keys", "to", "for"}:
                    if p_clean not in real_cols_map:
                        return {
                            "is_valid": False,
                            "error": f"Primary key column '#{p_clean}' does not exist in table '{resolved_table}'.",
                            "available_columns": list(real_cols_map.values())
                        }
                    key_columns.append(real_cols_map[p_clean])
                    
        if not key_columns:
            # Auto-detect PK from real cols
            pk_candidate = [c['name'] for c in cols_meta if c['name'].lower().endswith('_id') or c['name'].lower() == 'id']
            key_columns = [pk_candidate[0]] if pk_candidate else [cols_meta[0]['name']]
            
        # Parse Quality Rules
        validation_rules = []
        
        # 1. Uniqueness on PK
        for k in key_columns:
            validation_rules.append({"column": k, "rule": "unique", "value": ""})
            
        # 2. Not Null
        not_null_matches = re.findall(r"#?([a-zA-Z0-9_]+)\s+is\s+not\s+null", prompt, re.IGNORECASE)
        for col in not_null_matches:
            c_clean = clean_col(col)
            if c_clean in real_cols_map:
                validation_rules.append({"column": real_cols_map[c_clean], "rule": "not_null", "value": ""})
            else:
                return {
                    "is_valid": False,
                    "error": f"Column '#{col}' specified in NOT NULL rule does not exist in table '{resolved_table}'.",
                    "available_columns": list(real_cols_map.values())
                }
                
        # 3. Min Value
        min_matches = re.findall(r"#?([a-zA-Z0-9_]+)\s+has\s+min\s+([0-9.]+)", prompt, re.IGNORECASE)
        for col, min_val in min_matches:
            c_clean = clean_col(col)
            if c_clean in real_cols_map:
                validation_rules.append({"column": real_cols_map[c_clean], "rule": "min_value", "value": min_val})
            else:
                return {
                    "is_valid": False,
                    "error": f"Column '#{col}' specified in MIN rule does not exist in table '{resolved_table}'.",
                    "available_columns": list(real_cols_map.values())
                }
                
        # 4. Freshness
        fresh_match = re.search(r"freshness\s+(?:within|<=|<)?\s*([0-9]+[mhd])", prompt, re.IGNORECASE)
        if fresh_match:
            f_val = fresh_match.group(1)
            # Find date/timestamp column
            date_cols = [c['name'] for c in cols_meta if any(t in str(c.get('data_type','')).upper() for t in ('TIME', 'DATE'))]
            if date_cols:
                validation_rules.append({"column": date_cols[0], "rule": "freshness", "value": f_val})
                
        return {
            "is_valid": True,
            "source_conn_id": matched_conn.id,
            "source_conn_name": matched_conn.name,
            "source_table": resolved_table,
            "target_conn_id": matched_conn.id,
            "target_table": resolved_table,
            "key_columns": key_columns,
            "compare_columns": [c['name'] for c in cols_meta if c['name'] not in key_columns],
            "validation_rules": validation_rules,
            "validation_mode": "single",
            "is_scheduled": False,
            "schedule_interval": None
        }
    finally:
        db.close()

def test_nlp_parser_execution():
    res = parse_nlp_prompt("Run a single-table audit on @fake_database.orders with primary key #order_id.")
    assert res["is_valid"] is False
    assert "@fake_database" in res["error"]

if __name__ == "__main__":
    print("--- Test 1: User prompt with @postgres.orders ---")
    p1 = "Run a single-table audit on @postgres.orders with primary key #order_id. Ensure #customer_id is not null, #total_amount has min 0, and freshness within 2h. use this and test"
    print(parse_nlp_prompt(p1))

    print("\n--- Test 2: Invalid DB @fake_database ---")
    p2 = "Run a single-table audit on @fake_database.orders with primary key #order_id."
    print(parse_nlp_prompt(p2))

    print("\n--- Test 3: Invalid Table @postgres.fake_table_123 ---")
    p3 = "Run a single-table audit on @postgres.fake_table_123 with primary key #order_id."
    print(parse_nlp_prompt(p3))

    print("\n--- Test 4: Invalid Column @postgres.orders with primary key #fake_column ---")
    p4 = "Run a single-table audit on @postgres.orders with primary key #fake_column."
    print(parse_nlp_prompt(p4))
