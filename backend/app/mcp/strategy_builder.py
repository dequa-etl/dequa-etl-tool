"""
Reconciliation Strategy Builder for Dequa MCP v2.
Introspects schemas (supporting 200+ columns), computes deterministic schema hashes,
applies the 3-Tier Confidence Engine (AUTO_ACCEPT, REVIEW_REQUIRED, UNMAPPED),
and persists the approval-gated strategy in PostgreSQL.
"""

import logging
from typing import Dict, Any, List, Optional
from app.database.session import SessionLocal
from app.database import models
from app.core.config import settings
from app.services.schema_extractor import fetch_columns_with_types
from app.services.mapping_service import suggest_column_mappings
from app.mcp.strategy_store import strategy_store
from app.mcp.schema_hasher import compute_combined_schema_hash
from app.mcp.telemetry import record_strategy_created

logger = logging.getLogger(__name__)


def build_reconciliation_strategy(
    source_connection_id: int,
    target_connection_id: int,
    source_table: str,
    target_table: str,
    preferred_keys: Optional[List[str]] = None,
    tenant_id: int = 1,
    created_by: str = "analyst"
) -> Dict[str, Any]:
    """
    Introspects source and target tables, computes canonical schema hashes,
    evaluates confidence scoring against enterprise thresholds, and persists the strategy.
    """
    db = SessionLocal()
    try:
        # 1. Multi-Tenant Boundary Check: verify connection ownership
        src_conn = db.query(models.DataConnection).filter(
            models.DataConnection.id == source_connection_id,
            models.DataConnection.tenant_id == tenant_id,
            models.DataConnection.is_deleted == False
        ).first()

        tgt_conn = db.query(models.DataConnection).filter(
            models.DataConnection.id == target_connection_id,
            models.DataConnection.tenant_id == tenant_id,
            models.DataConnection.is_deleted == False
        ).first()

        if not src_conn:
            raise PermissionError(f"Access Denied: Source connection #{source_connection_id} not found in tenant {tenant_id}.")
        if not tgt_conn:
            raise PermissionError(f"Access Denied: Target connection #{target_connection_id} not found in tenant {tenant_id}.")

        src_conn_name = src_conn.name
        tgt_conn_name = tgt_conn.name
        src_db_type = src_conn.db_type
        tgt_db_type = tgt_conn.db_type

        # 2. Extract column metadata and types
        src_details = src_conn.connection_details or {}
        tgt_details = tgt_conn.connection_details or {}

        src_col_meta = fetch_columns_with_types(src_db_type, src_details, source_table)
        tgt_col_meta = fetch_columns_with_types(tgt_db_type, tgt_details, target_table)

        src_cols = [c["name"] for c in src_col_meta]
        tgt_cols = [c["name"] for c in tgt_col_meta]
        src_type_map = {c["name"]: c.get("data_type", "VARCHAR") for c in src_col_meta}
        tgt_type_map = {c["name"]: c.get("data_type", "VARCHAR") for c in tgt_col_meta}

        if not src_cols:
            raise ValueError(f"Could not load columns for source table '{source_table}'. Check table name and permissions.")
        if not tgt_cols:
            raise ValueError(f"Could not load columns for target table '{target_table}'. Check table name and permissions.")

        # 3. Compute Deterministic Schema Hash
        schema_hash = compute_combined_schema_hash(src_col_meta, tgt_col_meta)

        # 4. Detect Join Key candidates
        key_columns: List[str] = []
        if preferred_keys:
            key_columns = [k for k in preferred_keys if k in src_cols]

        if not key_columns:
            join_key_terms = ["id", "key", "code", "uuid", "uid", "order_id", "cust_id", "pk"]
            for term in join_key_terms:
                matched_src = [c for c in src_cols if c.lower() == term or c.lower().endswith(f"_{term}")]
                matched_tgt = [c for c in tgt_cols if c.lower() == term or c.lower().endswith(f"_{term}")]
                common = set(matched_src).intersection(set(matched_tgt))
                if common:
                    key_columns = list(common)[:2]
                    break

        if not key_columns:
            shared = [c for c in src_cols if c in tgt_cols]
            key_columns = [shared[0]] if shared else [src_cols[0]]

        # 5. Run Semantic & Heuristic Column Mapping
        suggestions = suggest_column_mappings(
            source_columns=src_cols,
            target_columns=tgt_cols,
            db=db,
            tenant_id=tenant_id
        )

        # Thresholds from Config
        auto_accept_th = getattr(settings, "MAPPING_AUTO_ACCEPT_THRESHOLD", 90.0)
        review_th = getattr(settings, "MAPPING_REVIEW_THRESHOLD", 75.0)

        auto_accept_list: List[Dict[str, Any]] = []
        review_required_list: List[Dict[str, Any]] = []
        unmapped_list: List[Dict[str, Any]] = []

        direct_matches: List[str] = []
        synonym_mappings: List[Dict[str, Any]] = []
        mapped_src_set = set(key_columns)
        mapped_tgt_set = set(key_columns)

        for s in suggestions:
            src_col = s["source"]
            tgt_col = s["target"]
            raw_conf = float(s.get("confidence", 0.0))
            conf_percent = round(raw_conf * 100, 1) if raw_conf <= 1.0 else round(raw_conf, 1)

            # Build multi-factor explanation list
            raw_reason = s.get("reason", [])
            if isinstance(raw_reason, list):
                reasons = list(raw_reason)
            else:
                reasons = []
                base_reason = str(raw_reason).lower()
                if "synonym" in base_reason or "semantic" in base_reason:
                    reasons.append("semantic_match")
                if "fuzzy" in base_reason or "similarity" in base_reason:
                    reasons.append("jaccard_similarity")
                if "prefix" in base_reason or "suffix" in base_reason:
                    reasons.append("shared_affix")
                if "exact" in base_reason or src_col.lower() == tgt_col.lower():
                    reasons.append("exact_match")
                if not reasons:
                    reasons.append("heuristic_match")

            mapping_item = {
                "source": src_col,
                "target": tgt_col,
                "confidence": conf_percent,
                "reason": reasons,
                "source_type": src_type_map.get(src_col, "UNKNOWN"),
                "target_type": tgt_type_map.get(tgt_col, "UNKNOWN")
            }

            if conf_percent >= auto_accept_th:
                mapping_item["tier"] = "AUTO_ACCEPT"
                auto_accept_list.append(mapping_item)
                if src_col.lower() == tgt_col.lower():
                    direct_matches.append(src_col)
                else:
                    synonym_mappings.append(mapping_item)
                mapped_src_set.add(src_col)
                mapped_tgt_set.add(tgt_col)
            elif conf_percent >= review_th:
                mapping_item["tier"] = "REVIEW_REQUIRED"
                review_required_list.append(mapping_item)
                synonym_mappings.append(mapping_item)
                mapped_src_set.add(src_col)
                mapped_tgt_set.add(tgt_col)
            else:
                mapping_item["tier"] = "UNMAPPED"
                unmapped_list.append(mapping_item)

        # Catch remaining exact case-insensitive matches not covered by suggestions
        for col in src_cols:
            if col not in mapped_src_set:
                exact_tgt = next((t for t in tgt_cols if t.lower() == col.lower() and t not in mapped_tgt_set), None)
                if exact_tgt:
                    direct_matches.append(col)
                    auto_accept_list.append({
                        "source": col,
                        "target": exact_tgt,
                        "confidence": 100.0,
                        "tier": "AUTO_ACCEPT",
                        "reason": ["exact_match"],
                        "source_type": src_type_map.get(col, "UNKNOWN"),
                        "target_type": tgt_type_map.get(exact_tgt, "UNKNOWN")
                    })
                    mapped_src_set.add(col)
                    mapped_tgt_set.add(exact_tgt)

        # 6. Identify Unmapped / Excluded Columns
        unmapped_source = [c for c in src_cols if c not in mapped_src_set]
        unmapped_target = [c for c in tgt_cols if c not in mapped_tgt_set]

        # 7. Synthesize Recommended format_config
        recommended_format_config: Dict[str, Any] = {
            "columns": {},
            "global": {
                "null_synonyms": ["N/A", "NULL", "null", "none", "", "\\N", "nan"]
            }
        }

        for col in direct_matches + [m["source"] for m in synonym_mappings]:
            stype = src_type_map.get(col, "").upper()
            if any(n in stype for n in ["FLOAT", "DOUBLE", "DECIMAL", "NUMERIC"]):
                recommended_format_config["columns"][col] = {
                    "rounding_places": 2,
                    "float_tolerance": 0.001
                }
            elif any(d in stype for d in ["TIME", "DATE"]):
                recommended_format_config["columns"][col] = {"trim_whitespace": True}
            elif any(s in stype for s in ["CHAR", "TEXT"]):
                recommended_format_config["columns"][col] = {"trim_whitespace": True}

        # 8. Confidence Report
        confidence_report = {
            "thresholds": {
                "auto_accept": auto_accept_th,
                "review_required": review_th
            },
            "summary": {
                "auto_accept_count": len(auto_accept_list),
                "review_required_count": len(review_required_list),
                "unmapped_source_count": len(unmapped_source),
                "unmapped_target_count": len(unmapped_target)
            },
            "auto_accepted": auto_accept_list,
            "review_required": review_required_list,
            "unmapped_source": unmapped_source,
            "unmapped_target": unmapped_target
        }

        # 9. Generate Structured Markdown Strategy Card
        summary_lines = [
            f"### 📋 Dequa Reconciliation Strategy (Schema Hash: `{schema_hash[:12]}`)",
            f"**Source**: `{src_conn_name}` (`{src_db_type}`) ➔ Table: `{source_table}` ({len(src_cols)} columns)",
            f"**Target**: `{tgt_conn_name}` (`{tgt_db_type}`) ➔ Table: `{target_table}` ({len(tgt_cols)} columns)",
            f"",
            f"🔑 **Primary Join Key(s)**: `{', '.join(key_columns)}`",
            f"",
            f"**3-Tier Confidence Parity Report**:",
            f"- 🟢 **AUTO_ACCEPT** (>= {auto_accept_th}%): **{len(auto_accept_list)}** columns",
            f"- 🟡 **REVIEW_REQUIRED** ({review_th}% - {auto_accept_th}%): **{len(review_required_list)}** columns",
            f"- ⚪ **UNMAPPED / EXCLUDED**: **{len(unmapped_source)}** source columns",
        ]

        if review_required_list:
            summary_lines.append("\n**⚠️ Columns Requiring Human Review**:")
            summary_lines.append("| Source Column | Target Column | Confidence | Explanations |")
            summary_lines.append("| :--- | :--- | :--- | :--- |")
            for m in review_required_list[:15]:
                reasons_str = ", ".join(m["reason"])
                summary_lines.append(f"| `{m['source']}` | `{m['target']}` | {m['confidence']}% | `{reasons_str}` |")

        summary_lines.extend([
            "",
            "> ⚠️ **HUMAN APPROVAL REQUIRED**",
            "> Next Steps:",
            "> 1. **Simulate execution (Dry-Run)**: Call `dequa.simulate_strategy` to inspect estimated memory & mismatches.",
            "> 2. **Approve strategy**: Call `dequa.approve_strategy` to commit human approval.",
            "> 3. **Execute**: Call `dequa.execute_strategy` (enforces schema hash & role check)."
        ])

        summary_markdown = "\n".join(summary_lines)

        strategy_payload = {
            "tenant_id": tenant_id,
            "source_connection_id": source_connection_id,
            "target_connection_id": target_connection_id,
            "source_connection_name": src_conn_name,
            "target_connection_name": tgt_conn_name,
            "source_table": source_table,
            "target_table": target_table,
            "source_columns": src_cols,
            "target_columns": tgt_cols,
            "source_column_metadata": src_col_meta,
            "target_column_metadata": tgt_col_meta,
            "key_columns": key_columns,
            "direct_matches": direct_matches,
            "synonym_mappings": synonym_mappings,
            "unmapped_source": unmapped_source,
            "unmapped_target": unmapped_target,
            "format_config": recommended_format_config,
            "confidence_report": confidence_report,
            "schema_hash": schema_hash,
            "created_by": created_by,
            "summary_markdown": summary_markdown,
            "status": "PENDING_SIMULATION"
        }

        # 10. Persist into PostgreSQL Store
        strategy_id = strategy_store.save_strategy(strategy_payload)
        record_strategy_created(tenant_id)

        return {
            "strategy_id": strategy_id,
            "status": "PENDING_SIMULATION",
            "schema_hash": schema_hash,
            "confidence_report": confidence_report,
            "summary_markdown": summary_markdown,
            "total_columns_source": len(src_cols),
            "total_columns_target": len(tgt_cols),
            "key_columns": key_columns,
            "approval_prompt": f"Strategy {strategy_id} generated and persisted in PostgreSQL. Awaiting simulation / approval."
        }

    finally:
        db.close()
