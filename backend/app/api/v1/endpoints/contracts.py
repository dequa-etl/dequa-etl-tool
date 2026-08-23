"""
Data Contracts API Endpoints

Provides contract validation capabilities for CI/CD pipelines, CLI gatekeepers,
and pre-commit automated checks.
"""

from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
import yaml

from app.services.contract_service import contract_engine
from app.services.schema_extractor import fetch_columns_metadata

router = APIRouter()


class DataContractValidateRequest(BaseModel):
    contract_yaml: Optional[str] = Field(None, description="Raw YAML string of the data contract")
    contract_dict: Optional[Dict[str, Any]] = Field(None, description="Parsed JSON/Dict of the data contract")
    actual_columns: Optional[List[Dict[str, Any]]] = Field(None, description="List of actual column schemas")
    connection_id: Optional[int] = Field(None, description="Database connection ID to introspect live schema")
    table_name: Optional[str] = Field(None, description="Table name to fetch schema from database")
    strict_mode: bool = Field(False, description="Strict mode flags uncontracted extra columns")


@router.post("/validate", response_model=Dict[str, Any])
async def validate_data_contract(request: DataContractValidateRequest):
    """
    Validate a Data Contract against an expected column schema or live database table.
    """
    contract_data = request.contract_dict

    # Parse YAML if provided as string
    if not contract_data and request.contract_yaml:
        try:
            contract_data = yaml.safe_load(request.contract_yaml)
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Failed to parse contract_yaml: {str(e)}"
            )

    if not contract_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Must provide either contract_yaml string or contract_dict object."
        )

    actual_columns = request.actual_columns or []

    # If connection_id and table_name are provided, introspect live schema from database
    if not actual_columns and request.connection_id and request.table_name:
        try:
            from app.database.session import SessionLocal
            from app.database import models
            db_session = SessionLocal()
            try:
                conn = db_session.query(models.DataConnection).filter(models.DataConnection.id == request.connection_id).first()
                if conn:
                    columns_data = fetch_columns_metadata(conn.db_type, conn.connection_details, request.table_name)
                    actual_columns = [
                        {
                            "name": col.get("column_name", col.get("name")),
                            "type": col.get("data_type", col.get("type")),
                            "nullable": col.get("is_nullable", True),
                            "primary_key": col.get("primary_key", False),
                        }
                        for col in columns_data
                    ]
            finally:
                db_session.close()
        except Exception:
            actual_columns = []

    # Run contract validation engine
    result = contract_engine.validate_contract(
        contract_data=contract_data,
        actual_columns=actual_columns,
        strict_mode=request.strict_mode
    )

    return result
