"""
Privacy Filter & Zero-Trust Metadata Safeguard

Enforces strict zero-trust data privacy rules ensuring that raw database records
never leave customer VPC boundaries. Strips sensitive PII and raw sample rows,
emitting only aggregated statistical metrics and metadata to the Dequa Control Plane.
"""

import re
from typing import Any, Dict, List, Union


# Common PII Regex Patterns
PII_PATTERNS = {
    "EMAIL": re.compile(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+"),
    "SSN": re.compile(r"\b\d{3}-\d{2}-\d{4}\b"),
    "CREDIT_CARD": re.compile(r"\b(?:\d[ -]*?){13,16}\b"),
    "IP_ADDRESS": re.compile(r"\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b"),
}


class PrivacySafeguardFilter:
    """Sanitizes outgoing payload objects to enforce zero-trust metadata-only privacy."""

    @staticmethod
    def is_pii_value(val: Any) -> bool:
        """Check if string value matches common PII patterns."""
        if not isinstance(val, str):
            return False
        return any(pattern.search(val) for pattern in PII_PATTERNS.values())

    def sanitize_payload(
        self,
        payload: Dict[str, Any],
        zero_trust_mode: bool = True,
        mask_pii: bool = True
    ) -> Dict[str, Any]:
        """
        Sanitizes job results, schema diffs, or diagnostic outputs.

        In zero_trust_mode=True, all raw sample rows (e.g., mismatch_samples, sample_rows)
        are completely removed, leaving only aggregated metric counters.
        """
        sanitized = dict(payload)

        # 1. Strip raw row samples in Zero-Trust mode
        if zero_trust_mode:
            sample_keys = [
                "mismatch_samples",
                "sample_rows",
                "raw_records",
                "sample_data",
                "source_samples",
                "target_samples"
            ]
            for key in sample_keys:
                if key in sanitized:
                    sanitized[key] = f"[REDACTED: Zero-Trust VPC Policy Enabled — {len(sanitized[key]) if isinstance(sanitized[key], list) else 0} rows suppressed]"

        # 2. Mask PII in text strings and diagnostic messages
        if mask_pii:
            for key, val in list(sanitized.items()):
                if isinstance(val, str):
                    masked_val = val
                    for pii_type, pattern in PII_PATTERNS.items():
                        masked_val = pattern.sub(f"[{pii_type}_MASKED]", masked_val)
                    sanitized[key] = masked_val

        return sanitized


privacy_filter = PrivacySafeguardFilter()
