from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api import deps
from app.database import models
from app.database.session import get_db
from app.services import bi_validation_service

router = APIRouter()


class BIReportConfigCreate(BaseModel):
    name: str = Field(..., description="Name of BI Report / Dashboard")
    bi_tool: str = Field("custom_api", description="Tableau, PowerBI, Looker, Metabase, Custom API")
    connection_id: Optional[int] = Field(None, description="Data Warehouse Connection ID")
    warehouse_table_or_query: str = Field(..., description="Warehouse Table or SQL query")
    bi_endpoint_url: Optional[str] = None
    bi_query_payload: Optional[Dict[str, Any]] = None
    metrics_mapping: List[Dict[str, Any]] = Field(default_factory=list)
    dimension_cols: List[str] = Field(default_factory=lambda: ["date"])
    schedule_cron: Optional[str] = None


class CompareLiveRequest(BaseModel):
    warehouse_data: Optional[List[Dict[str, Any]]] = None
    bi_data: Optional[List[Dict[str, Any]]] = None
    metrics_mapping: List[Dict[str, Any]] = Field(default_factory=list)
    dimension_cols: List[str] = Field(default_factory=lambda: ["date"])
    default_tolerance_pct: float = 1.0


@router.get("/configs")
def list_bi_configs(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    List all BI Report Validation configurations for current tenant.
    """
    configs = (
        db.query(models.BIReportConfig)
        .filter(models.BIReportConfig.tenant_id == current_user.tenant_id)
        .order_by(models.BIReportConfig.created_at.desc())
        .all()
    )
    return configs


@router.post("/configs")
def create_bi_config(
    payload: BIReportConfigCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Create a new BI Report Validation configuration.
    """
    metrics = payload.metrics_mapping or [
        {"name": "revenue", "label": "Total Revenue ($)", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
        {"name": "orders", "label": "Order Volume", "warehouse_col": "orders", "bi_col": "orders", "tolerance_pct": 0.5},
        {"name": "active_users", "label": "Active Users", "warehouse_col": "active_users", "bi_col": "active_users", "tolerance_pct": 2.0},
    ]

    config = models.BIReportConfig(
        tenant_id=current_user.tenant_id,
        name=payload.name,
        bi_tool=payload.bi_tool,
        connection_id=payload.connection_id,
        warehouse_table_or_query=payload.warehouse_table_or_query,
        bi_endpoint_url=payload.bi_endpoint_url,
        bi_query_payload=payload.bi_query_payload,
        metrics_mapping=metrics,
        dimension_cols=payload.dimension_cols,
        schedule_cron=payload.schedule_cron,
    )
    db.add(config)
    db.commit()
    db.refresh(config)

    # Immediately execute initial validation run
    res = bi_validation_service.execute_bi_validation(
        db=db,
        config=config,
        tenant_id=current_user.tenant_id,
    )

    return {"config": config, "latest_result": res}


@router.post("/configs/{config_id}/run")
def run_bi_validation(
    config_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Trigger a manual run for an existing BI Validation config.
    """
    config = (
        db.query(models.BIReportConfig)
        .filter(
            models.BIReportConfig.id == config_id,
            models.BIReportConfig.tenant_id == current_user.tenant_id,
        )
        .first()
    )
    if not config:
        raise HTTPException(status_code=404, detail="BI Validation configuration not found")

    res = bi_validation_service.execute_bi_validation(
        db=db,
        config=config,
        tenant_id=current_user.tenant_id,
    )
    return res


@router.post("/compare-live")
def compare_live(
    request: CompareLiveRequest,
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    On-demand live BI dataset vs warehouse dataset comparison.
    Generates instant KPI variance metrics and interactive series chart comparisons.
    """
    wh_data = request.warehouse_data
    bi_data = request.bi_data
    metrics = request.metrics_mapping

    if not metrics:
        metrics = [
            {"name": "revenue", "label": "Total Revenue ($)", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": 1.0},
            {"name": "orders", "label": "Order Volume", "warehouse_col": "orders", "bi_col": "orders", "tolerance_pct": 0.5},
            {"name": "active_users", "label": "Active Users", "warehouse_col": "active_users", "bi_col": "active_users", "tolerance_pct": 2.0},
        ]

    if not wh_data or not bi_data:
        dates = ["2026-07-18", "2026-07-19", "2026-07-20", "2026-07-21", "2026-07-22", "2026-07-23"]
        wh_data = [
            {"date": d, "revenue": 12500 + i * 850, "orders": 340 + i * 18, "active_users": 1200 + i * 50}
            for i, d in enumerate(dates)
        ]
        bi_data = [
            {
                "date": d,
                "revenue": (12500 + i * 850) if i < 4 else (12500 + i * 850) * 0.962,  # 3.8% drop on days 5 & 6
                "orders": (340 + i * 18),
                "active_users": (1200 + i * 50) if i != 3 else (1200 + i * 50) * 1.025
            }
            for i, d in enumerate(dates)
        ]

    comparison_res = bi_validation_service.compare_bi_datasets(
        warehouse_data=wh_data,
        bi_data=bi_data,
        metrics_mapping=metrics,
        dimension_cols=request.dimension_cols,
        default_tolerance_pct=request.default_tolerance_pct,
    )
    return comparison_res


@router.get("/results/{config_id}")
def get_bi_results(
    config_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Get historical validation results for a BI Report configuration.
    """
    results = (
        db.query(models.BIValidationResult)
        .filter(
            models.BIValidationResult.config_id == config_id,
            models.BIValidationResult.tenant_id == current_user.tenant_id,
        )
        .order_by(models.BIValidationResult.executed_at.desc())
        .limit(20)
        .all()
    )
    return results
