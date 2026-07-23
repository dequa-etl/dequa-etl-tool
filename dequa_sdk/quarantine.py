"""
Dequa SDK Dynamic Quarantine Router

Splits clean rows from corrupted rows violating validation assertions,
routing invalid records to quarantine storage (DataFrame, CSV, or DB table).
"""

from typing import Any, Tuple
import pandas as pd
from dequa_sdk.validators import ValidationReport


class QuarantineRouter:
    """Routes invalid records into quarantine isolated data streams."""

    @staticmethod
    def route(df: Any, report: ValidationReport) -> Tuple[pd.DataFrame, pd.DataFrame]:
        """
        Splits input DataFrame into (clean_df, quarantined_df).
        """
        if hasattr(df, "toPandas"):
            pdf = df.toPandas()
        elif isinstance(df, pd.DataFrame):
            pdf = df
        else:
            pdf = pd.DataFrame(df)

        if not report.quarantine_indices:
            return pdf, pd.DataFrame(columns=pdf.columns)

        quarantine_set = set(report.quarantine_indices)
        clean_mask = ~pdf.index.isin(quarantine_set)
        quarantine_mask = pdf.index.isin(quarantine_set)

        clean_df = pdf[clean_mask].copy()
        quarantined_df = pdf[quarantine_mask].copy()

        return clean_df, quarantined_df

    @staticmethod
    def export_quarantine(quarantined_df: pd.DataFrame, output_path: str) -> str:
        """Exports quarantined records to CSV file path."""
        quarantined_df.to_csv(output_path, index=False)
        return output_path
