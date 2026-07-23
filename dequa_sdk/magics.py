"""
Dequa IPython Magic Extensions for Jupyter & Databricks Notebooks
"""

from typing import Any
import pandas as pd

try:
    from IPython.core.magic import Magics, magics_class, line_magic, cell_magic
except ImportError:
    # Graceful fallback if IPython is not installed
    class Magics:
        pass
    def magics_class(cls): return cls
    def line_magic(func): return func
    def cell_magic(func): return func

from dequa_sdk.validators import validate
from dequa_sdk.quarantine import QuarantineRouter


@magics_class
class DequaMagics(Magics):
    """IPython magic commands for interactive data quality testing."""

    @line_magic
    def dequa_profile(self, line: str):
        """Line magic to quickly profile a pandas dataframe variable: %dequa_profile my_df"""
        var_name = line.strip()
        if not var_name or var_name not in self.shell.user_ns:
            print(f"Error: Variable '{var_name}' not found in notebook namespace.")
            return

        val = self.shell.user_ns[var_name]
        if isinstance(val, pd.DataFrame):
            print(f"━━━ Dequa Profile: {var_name} ━━━")
            print(f"Shape: {val.shape[0]} rows × {val.shape[1]} columns")
            print(f"Null Cells Total: {val.isna().sum().sum()}")
            print(f"Duplicate Rows: {val.duplicated().sum()}")
            print("\nColumn Null Ratios:")
            print((val.isna().mean() * 100.0).round(2).to_string())

    @cell_magic
    def dequa_test(self, line: str, cell: str):
        """Cell magic to run assertions on a dataframe variable."""
        var_name = line.strip()
        if not var_name or var_name not in self.shell.user_ns:
            print(f"Error: Variable '{var_name}' not found.")
            return

        df = self.shell.user_ns[var_name]
        rules = [line.strip() for line in cell.strip().split("\n") if line.strip() and not line.startswith("#")]

        report = validate(df, rules, dataset_name=var_name)
        print(f"━━━ Dequa Validation Results for '{var_name}' ━━━")
        print(f"Status: {'PASS ✅' if report.is_success else 'FAIL ❌'}")
        print(f"Pass Rate: {report.pass_rate}% ({len(report.passed_rules)}/{len(rules)} rules passed)")

        if report.failed_rules:
            print(f"\nFailed Rules ({len(report.failed_rules)}):")
            for r in report.failed_rules:
                print(f"  - ❌ {r}")


def load_ipython_extension(ipython):
    """Entry point for %load_ext dequa_sdk.magics"""
    ipython.register_magics(DequaMagics)
