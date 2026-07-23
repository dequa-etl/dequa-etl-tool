"""
Contract Service — OpenAPI/OpenDataContract Parser and Schema Contract Validator

Validates declarative YAML/JSON Data Contracts against active database table schemas
to catch breaking changes (missing columns, type mismatches, nullability changes)
before deployment in CI/CD pipelines.
"""

from typing import Any, Dict, List, Optional


class DataContractEngine:
    """Parses and evaluates Data Contracts against database table metadata."""

    @staticmethod
    def normalize_type(raw_type: str) -> str:
        """Normalize database/contract column types for accurate cross-dialect comparison."""
        t = str(raw_type).lower().strip()
        if any(x in t for x in ["int", "bigint", "smallint", "number"]):
            return "integer"
        if any(x in t for x in ["char", "text", "string", "varchar"]):
            return "string"
        if any(x in t for x in ["float", "double", "decimal", "numeric", "real"]):
            return "numeric"
        if any(x in t for x in ["bool", "boolean"]):
            return "boolean"
        if any(x in t for x in ["date", "time", "timestamp", "datetime"]):
            return "timestamp"
        if any(x in t for x in ["json", "jsonb"]):
            return "json"
        return t

    def validate_contract(
        self,
        contract_data: Dict[str, Any],
        actual_columns: List[Dict[str, Any]],
        strict_mode: bool = False,
    ) -> Dict[str, Any]:
        """
        Compares a Data Contract definition against actual database table columns.

        actual_columns format expected:
        [{"name": "col1", "type": "INTEGER", "nullable": False, "primary_key": True}, ...]
        """
        violations: List[Dict[str, Any]] = []
        warnings: List[Dict[str, Any]] = []
        contract_schema = contract_data.get("schema", [])

        # Build lookup table for actual DB columns
        actual_by_name = {col["name"].lower(): col for col in actual_columns}
        contract_cols_set = set()

        for expected in contract_schema:
            col_name = str(expected.get("column", expected.get("name", ""))).strip().lower()
            if not col_name:
                continue

            contract_cols_set.add(col_name)
            expected_type = expected.get("type", "")
            expected_nullable = expected.get("nullable", True)
            expected_pk = expected.get("primary_key", False)

            if col_name not in actual_by_name:
                violations.append({
                    "severity": "CRITICAL",
                    "column": col_name,
                    "issue": "MISSING_COLUMN",
                    "message": f"Required column '{col_name}' specified in contract is missing in database table."
                })
                continue

            actual_col = actual_by_name[col_name]
            actual_type = str(actual_col.get("type", ""))
            actual_nullable = actual_col.get("nullable", True)

            # Check Type Mismatch
            norm_expected = self.normalize_type(expected_type)
            norm_actual = self.normalize_type(actual_type)

            if norm_expected and norm_actual and norm_expected != norm_actual:
                violations.append({
                    "severity": "HIGH",
                    "column": col_name,
                    "issue": "TYPE_MISMATCH",
                    "expected_type": expected_type,
                    "actual_type": actual_type,
                    "message": f"Column '{col_name}' type mismatch: contract expects '{expected_type}', database has '{actual_type}'."
                })

            # Check Nullability Constraint Violation
            if expected_nullable is False and actual_nullable is True:
                violations.append({
                    "severity": "HIGH",
                    "column": col_name,
                    "issue": "NULLABILITY_VIOLATION",
                    "message": f"Column '{col_name}' is required non-nullable in contract, but database permits NULLs."
                })

        # Strict Mode check for unexpected extra columns
        if strict_mode:
            for actual_name in actual_by_name:
                if actual_name not in contract_cols_set:
                    warnings.append({
                        "severity": "MEDIUM",
                        "column": actual_name,
                        "issue": "UNCONTRACTED_COLUMN",
                        "message": f"Database column '{actual_name}' is not declared in the strict data contract."
                    })

        is_valid = len(violations) == 0

        return {
            "status": "PASS" if is_valid else "FAIL",
            "is_valid": is_valid,
            "dataset": contract_data.get("dataset", contract_data.get("table", "unknown")),
            "total_contract_columns": len(contract_schema),
            "total_actual_columns": len(actual_columns),
            "violations_count": len(violations),
            "warnings_count": len(warnings),
            "violations": violations,
            "warnings": warnings,
            "summary": "Data contract validation passed successfully." if is_valid else f"Found {len(violations)} breaking contract violations."
        }


contract_engine = DataContractEngine()
