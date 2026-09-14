"""
Tabular Data Diff & Cell-Level Discrepancy Matrix Service
Computes fine-grained cell diffs, row mutations, and column distribution shifts
across live PostgreSQL tables (e.g. raw_orders vs staging_orders).
"""

from typing import Any, Dict, List, Optional, Set
from datetime import datetime
from app.services.db_helper import execute_raw_sql, get_public_tables, get_table_columns

class TabularDataDiffService:
    """Computes fine-grained cell-level diffs and distribution shifts."""

    def compare_records(
        self,
        source_records: List[Dict[str, Any]],
        target_records: List[Dict[str, Any]],
        key_columns: List[str],
        compare_columns: Optional[List[str]] = None,
        max_diff_rows: int = 100
    ) -> Dict[str, Any]:
        """Compares source and target record sets using key columns as join anchors."""
        if not key_columns:
            sample_keys = list(source_records[0].keys()) if source_records else []
            key_columns = ["order_id"] if "order_id" in sample_keys else (["id"] if "id" in sample_keys else ([sample_keys[0]] if sample_keys else ["row_index"]))

        # Determine columns to compare
        all_cols: Set[str] = set()
        for r in source_records + target_records:
            all_cols.update(r.keys())
        
        cmp_cols = compare_columns or [c for c in sorted(all_cols) if c not in key_columns]

        # Index records by composite primary key
        def make_key(rec: Dict[str, Any]) -> str:
            return "|".join(str(rec.get(k, "")) for k in key_columns)

        source_map = {make_key(r): r for r in source_records}
        target_map = {make_key(r): r for r in target_records}

        source_keys = set(source_map.keys())
        target_keys = set(target_map.keys())

        identical_keys = []
        modified_rows = []
        added_keys = target_keys - source_keys      # In target but not source
        deleted_keys = source_keys - target_keys    # In source but not target

        common_keys = source_keys & target_keys

        for k in common_keys:
            s_row = source_map[k]
            t_row = target_map[k]
            diff_cells: Dict[str, Dict[str, Any]] = {}

            for col in cmp_cols:
                s_val = s_row.get(col)
                t_val = t_row.get(col)

                if s_val != t_val:
                    # Calculate numeric delta if possible
                    delta_pct = None
                    if isinstance(s_val, (int, float)) and isinstance(t_val, (int, float)) and s_val != 0:
                        delta_pct = round(((t_val - s_val) / abs(s_val)) * 100.0, 2)

                    diff_cells[col] = {
                        "source_value": s_val,
                        "target_value": t_val,
                        "delta_pct": delta_pct,
                        "type_mismatch": type(s_val).__name__ != type(t_val).__name__ if s_val is not None and t_val is not None else False
                    }

            if diff_cells:
                modified_rows.append({
                    "row_key": k,
                    "key_values": {kc: s_row.get(kc) for kc in key_columns},
                    "diff_type": "MODIFIED",
                    "source_record": s_row,
                    "target_record": t_row,
                    "changed_cells": diff_cells,
                    "changes_count": len(diff_cells)
                })
            else:
                identical_keys.append(k)

        # Build formatted added rows
        added_rows = [
            {
                "row_key": k,
                "key_values": {kc: target_map[k].get(kc) for kc in key_columns},
                "diff_type": "ADDED",
                "source_record": None,
                "target_record": target_map[k],
                "changed_cells": {},
                "changes_count": len(target_map[k])
            }
            for k in list(added_keys)[:max_diff_rows]
        ]

        # Build formatted deleted rows
        deleted_rows = [
            {
                "row_key": k,
                "key_values": {kc: source_map[k].get(kc) for kc in key_columns},
                "diff_type": "DELETED",
                "source_record": source_map[k],
                "target_record": None,
                "changed_cells": {},
                "changes_count": len(source_map[k])
            }
            for k in list(deleted_keys)[:max_diff_rows]
        ]

        total_source = len(source_records)
        total_target = len(target_records)
        matched_count = len(identical_keys)
        match_rate = round((matched_count / max(total_source, 1)) * 100.0, 2)

        # Column-level mutation stats
        column_drift_stats: Dict[str, Dict[str, Any]] = {}
        for col in cmp_cols:
            mod_count = sum(1 for mr in modified_rows if col in mr["changed_cells"])
            column_drift_stats[col] = {
                "mutations_count": mod_count,
                "mutation_rate_pct": round((mod_count / max(len(common_keys), 1)) * 100.0, 2),
                "is_drifting": (mod_count / max(len(common_keys), 1)) > 0.05
            }

        return {
            "summary": {
                "total_source_rows": total_source,
                "total_target_rows": total_target,
                "matched_identical_rows": matched_count,
                "modified_rows_count": len(modified_rows),
                "added_rows_count": len(added_keys),
                "deleted_rows_count": len(deleted_keys),
                "overall_match_rate_pct": match_rate,
                "key_columns": key_columns,
                "compared_columns": cmp_cols,
                "timestamp": datetime.utcnow().isoformat()
            },
            "column_drift_stats": column_drift_stats,
            "modified_rows": modified_rows[:max_diff_rows],
            "added_rows": added_rows,
            "deleted_rows": deleted_rows,
            "sample_identical_rows": [source_map[k] for k in identical_keys[:5]]
        }

    def generate_demo_diff(self, table_name: str = "dim_customer_orders") -> Dict[str, Any]:
        """
        Generates real tabular diff by querying PostgreSQL raw_orders vs staging_orders.
        Falls back to demo seed data if tables are not found.
        """
        source = execute_raw_sql("SELECT * FROM raw_orders ORDER BY order_id;")
        target = execute_raw_sql("SELECT * FROM staging_orders ORDER BY order_id;")

        if source and target:
            return self.compare_records(source, target, key_columns=["order_id"])

        # Fallback if DB tables aren't yet populated
        fallback_source = [
            {"order_id": 101, "customer_name": "Acme Corp", "amount": 1250.00, "status": "COMPLETED", "region": "US-East", "discount_pct": 0.05},
            {"order_id": 102, "customer_name": "Globex Inc", "amount": 840.50, "status": "PENDING", "region": "EU-West", "discount_pct": 0.00},
            {"order_id": 103, "customer_name": "Soylent Co", "amount": 2300.00, "status": "COMPLETED", "region": "US-West", "discount_pct": 0.10},
            {"order_id": 104, "customer_name": "Initech Ltd", "amount": 450.00, "status": "REFUNDED", "region": "US-East", "discount_pct": 0.00},
            {"order_id": 105, "customer_name": "Umbrella Corp", "amount": 9200.00, "status": "COMPLETED", "region": "APAC", "discount_pct": 0.15},
            {"order_id": 106, "customer_name": "Hooli", "amount": 5400.00, "status": "COMPLETED", "region": "US-West", "discount_pct": 0.08},
            {"order_id": 107, "customer_name": "Massive Dynamic", "amount": 3100.00, "status": "COMPLETED", "region": "US-East", "discount_pct": 0.05},
        ]
        fallback_target = [
            {"order_id": 101, "customer_name": "Acme Corp", "amount": 1250.00, "status": "COMPLETED", "region": "US-East", "discount_pct": 0.05},
            {"order_id": 102, "customer_name": "Globex Inc", "amount": 890.50, "status": "COMPLETED", "region": "EU-West", "discount_pct": 0.00},
            {"order_id": 103, "customer_name": "Soylent Co", "amount": 2300.00, "status": "COMPLETED", "region": "US-West", "discount_pct": 0.12},
            {"order_id": 105, "customer_name": "Umbrella Corp", "amount": 9200.00, "status": "COMPLETED", "region": "APAC", "discount_pct": 0.15},
            {"order_id": 106, "customer_name": "Hooli", "amount": 5400.00, "status": "FAILED", "region": "US-West", "discount_pct": 0.08},
            {"order_id": 107, "customer_name": "Massive Dynamic", "amount": 3100.00, "status": "COMPLETED", "region": "US-East", "discount_pct": 0.05},
            {"order_id": 108, "customer_name": "Cyberdyne Systems", "amount": 14200.00, "status": "PENDING", "region": "US-Central", "discount_pct": 0.20},
        ]
        return self.compare_records(fallback_source, fallback_target, key_columns=["order_id"])

    def compare_database_tables(self, source_table: str, target_table: str, key_columns: List[str]) -> Dict[str, Any]:
        """Queries two arbitrary tables directly from PostgreSQL and returns their cell diff."""
        source = execute_raw_sql(f"SELECT * FROM {source_table};")
        target = execute_raw_sql(f"SELECT * FROM {target_table};")
        return self.compare_records(source, target, key_columns=key_columns)

    def list_available_tables(self) -> List[Dict[str, Any]]:
        """Returns tables available for diff comparison."""
        return get_public_tables()

data_diff_service = TabularDataDiffService()
