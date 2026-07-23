"""
AI Automated SQL Patch & Remediation Generator

Synthesizes executable SQL remediation and backfill statements to fix
quarantined/corrupted records based on validation rule violations.
"""

from typing import Any, Dict, List


class SQLPatchGenerator:
    """Generates remediation SQL queries for self-healing pipelines."""

    def generate_patch_sql(
        self,
        table_name: str,
        violated_rules: List[str],
        quarantine_table: str = "_quarantine"
    ) -> Dict[str, Any]:
        """
        Generates SQL statements for cleansing and backfilling data from quarantine.
        """
        patch_queries = []
        explanation = []

        for rule in violated_rules:
            if "not_null" in rule:
                col = rule.split("(")[1].split(")")[0].strip()
                patch_queries.append(f"UPDATE {table_name} SET {col} = 'UNKNOWN' WHERE {col} IS NULL;")
                explanation.append(f"Fills missing NULL values in column '{col}' with 'UNKNOWN' fallback.")

            elif "min_value" in rule:
                parts = rule.split("(")[1].split(")")[0].split(",")
                col = parts[0].strip()
                min_val = parts[1].strip()
                patch_queries.append(f"UPDATE {table_name} SET {col} = {min_val} WHERE {col} < {min_val};")
                explanation.append(f"Clamps out-of-bounds negative values in '{col}' to minimum threshold {min_val}.")

            elif "unique" in rule:
                col = rule.split("(")[1].split(")")[0].strip()
                patch_queries.append(f"DELETE FROM {table_name} WHERE rowid NOT IN (SELECT MIN(rowid) FROM {table_name} GROUP BY {col});")
                explanation.append(f"Deduplicates rows matching on unique key column '{col}', keeping earliest record.")

        if not patch_queries:
            patch_queries.append(f"-- No automated patch available for rules: {violated_rules}")
            explanation.append("Manual review recommended.")

        full_sql = "\n".join(patch_queries)

        return {
            "table_name": table_name,
            "patch_sql": full_sql,
            "queries_count": len(patch_queries),
            "explanation": " ".join(explanation),
            "safety_level": "SAFE_REMEDIATION",
            "requires_approval": True
        }


patch_generator = SQLPatchGenerator()
