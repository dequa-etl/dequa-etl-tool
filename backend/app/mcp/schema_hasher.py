"""
Deterministic Schema Hashing Engine for Dequa MCP v2.
Calculates cryptographic SHA-256 signatures of table schemas to guarantee
that data structures have not mutated between strategy approval and execution.
"""

import hashlib
import json
from typing import List, Dict, Any


def compute_table_schema_hash(columns: List[Dict[str, Any]]) -> str:
    """
    Computes a canonical SHA-256 hash for a table's column structure.
    Canonical format: sorted list of "col_name:DATA_TYPE:nullable"
    """
    normalized_cols = []
    for c in columns:
        name = str(c.get("name", "")).strip().lower()
        dtype = str(c.get("data_type", "VARCHAR")).strip().upper()
        nullable = str(c.get("nullable", True)).lower()
        normalized_cols.append(f"{name}:{dtype}:{nullable}")

    # Sort alphabetically to guarantee deterministic hash regardless of query order
    normalized_cols.sort()
    signature_payload = "|".join(normalized_cols).encode("utf-8")
    return hashlib.sha256(signature_payload).hexdigest()


def compute_combined_schema_hash(source_columns: List[Dict[str, Any]], target_columns: List[Dict[str, Any]]) -> str:
    """
    Computes a single unified SHA-256 signature covering both source and target schemas.
    """
    src_hash = compute_table_schema_hash(source_columns)
    tgt_hash = compute_table_schema_hash(target_columns)
    combined = f"SRC={src_hash}::TGT={tgt_hash}".encode("utf-8")
    return hashlib.sha256(combined).hexdigest()

