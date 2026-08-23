"""
Dequa SDK DataFrame Validation Engine

Provides inline validation rules for Pandas, Polars, and PySpark DataFrames.
"""

from typing import Any, Dict, List, Optional, Tuple, Union
import re
import pandas as pd


class ValidationReport:
    """Validation execution result details."""

    def __init__(self, dataset_name: str, total_rows: int):
        self.dataset_name = dataset_name
        self.total_rows = total_rows
        self.passed_rules: List[str] = []
        self.failed_rules: List[str] = []
        self.rule_details: List[Dict[str, Any]] = []
        self.quarantine_indices: List[int] = []

    @property
    def is_success(self) -> bool:
        return len(self.failed_rules) == 0

    @property
    def pass_rate(self) -> float:
        total = len(self.passed_rules) + len(self.failed_rules)
        return (len(self.passed_rules) / total * 100.0) if total > 0 else 100.0

    def to_dict(self) -> Dict[str, Any]:
        return {
            "dataset_name": self.dataset_name,
            "total_rows": self.total_rows,
            "is_success": self.is_success,
            "pass_rate": round(self.pass_rate, 2),
            "passed_rules_count": len(self.passed_rules),
            "failed_rules_count": len(self.failed_rules),
            "failed_rules": self.failed_rules,
            "rule_details": self.rule_details,
            "quarantined_rows_count": len(self.quarantine_indices)
        }


def _parse_rule(rule_str: str) -> Tuple[str, List[str]]:
    """Parse rule strings like 'not_null(customer_id)' into ('not_null', ['customer_id'])."""
    match = re.match(r"^(\w+)\((.*)\)$", rule_str.strip())
    if not match:
        return rule_str.strip(), []
    func = match.group(1).lower()
    args_raw = match.group(2)
    args = [arg.strip().strip("'\"") for arg in args_raw.split(",") if arg.strip()]
    return func, args


def validate(
    df: Any,
    rules: List[str],
    dataset_name: str = "dataset",
    on_failure: str = "warn"
) -> ValidationReport:
    """
    Validate a DataFrame against assertion rules.

    :param df: Pandas DataFrame or PySpark DataFrame
    :param rules: List of rule strings, e.g. ["not_null(id)", "min_value(amount, 0)", "unique(id)"]
    :param dataset_name: Name identifier for the dataset
    :param on_failure: Strategy when validation fails ("warn", "raise", "quarantine")
    """
    total_rows = len(df) if hasattr(df, "__len__") else 0
    report = ValidationReport(dataset_name=dataset_name, total_rows=total_rows)

    # Convert to Pandas if PySpark DataFrame passed
    if hasattr(df, "toPandas"):
        pdf = df.toPandas()
    elif isinstance(df, pd.DataFrame):
        pdf = df
    else:
        pdf = pd.DataFrame(df)

    quarantine_indices = set()

    for rule_str in rules:
        func_name, args = _parse_rule(rule_str)
        is_passed = True
        failed_count = 0

        if func_name == "not_null" and args:
            col = args[0]
            if col in pdf.columns:
                null_mask = pdf[col].isna()
                failed_count = int(null_mask.sum())
                if failed_count > 0:
                    is_passed = False
                    quarantine_indices.update(pdf[null_mask].index.tolist())

        elif func_name == "min_value" and len(args) >= 2:
            col, min_val = args[0], float(args[1])
            if col in pdf.columns:
                min_mask = pdf[col] < min_val
                failed_count = int(min_mask.sum())
                if failed_count > 0:
                    is_passed = False
                    quarantine_indices.update(pdf[min_mask].index.tolist())

        elif func_name == "max_value" and len(args) >= 2:
            col, max_val = args[0], float(args[1])
            if col in pdf.columns:
                max_mask = pdf[col] > max_val
                failed_count = int(max_mask.sum())
                if failed_count > 0:
                    is_passed = False
                    quarantine_indices.update(pdf[max_mask].index.tolist())

        elif func_name == "unique" and args:
            col = args[0]
            if col in pdf.columns:
                dup_mask = pdf[col].duplicated(keep=False)
                failed_count = int(dup_mask.sum())
                if failed_count > 0:
                    is_passed = False
                    quarantine_indices.update(pdf[dup_mask].index.tolist())

        elif func_name == "regex" and len(args) >= 2:
            col, pattern = args[0], args[1]
            if col in pdf.columns:
                regex_mask = ~pdf[col].astype(str).str.contains(pattern, na=False, regex=True)
                failed_count = int(regex_mask.sum())
                if failed_count > 0:
                    is_passed = False
                    quarantine_indices.update(pdf[regex_mask].index.tolist())

        if is_passed:
            report.passed_rules.append(rule_str)
        else:
            report.failed_rules.append(rule_str)

        report.rule_details.append({
            "rule": rule_str,
            "status": "PASS" if is_passed else "FAIL",
            "failed_records_count": failed_count
        })

    report.quarantine_indices = sorted(list(quarantine_indices))

    if not report.is_success and on_failure == "raise":
        raise ValueError(f"Dequa Validation Failed for '{dataset_name}': {len(report.failed_rules)} rules violated.")

    return report
