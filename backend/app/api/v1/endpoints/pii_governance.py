"""
AI PII Discovery & Sensitive Data Governance API Endpoints
"""

from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Body
from app.services.pii_discovery_service import pii_discovery_service
from app.api.deps import get_current_user_flexible

router = APIRouter()


@router.get("/fleet-inventory", summary="Get fleet-wide PII inventory and compliance score")
async def get_fleet_inventory(
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Returns scanned tables, discovered sensitive categories, and compliance grades."""
    return pii_discovery_service.get_fleet_inventory()


@router.post("/scan-table", summary="Scan table columns and samples for sensitive PII")
async def scan_table_pii(
    payload: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Scans column metadata and sample rows to classify PII and output masking DDL."""
    table_name = payload.get("table_name", "sample_table")
    columns = payload.get("columns", [])
    sample_rows = payload.get("sample_rows")

    return pii_discovery_service.scan_columns_for_pii(
        table_name=table_name,
        columns=columns,
        sample_rows=sample_rows
    )


@router.post("/apply-masking", summary="Apply dynamic data masking to record batch")
async def apply_masking(
    payload: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Applies redaction, hashing, and partial masking rules to dataset."""
    records = payload.get("records", [])
    table_name = payload.get("table_name")
    masked = pii_discovery_service.apply_masking(records, table_name=table_name)
    return {"masked_records": masked, "count": len(masked)}


@router.get("/compliance-audit", summary="Generate GDPR/HIPAA compliance audit report")
async def get_compliance_audit(
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Generates official compliance report for GDPR, HIPAA, and PCI-DSS."""
    return pii_discovery_service.get_compliance_audit()
