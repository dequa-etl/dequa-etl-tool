import ipaddress
import json
import logging
import os
import socket
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api import deps
from app.database import models
from app.database.session import get_db
from app.services import bi_validation_service

router = APIRouter()
logger = logging.getLogger(__name__)


def _validate_bi_endpoint_url(raw_url: str) -> str:
    """Validate outbound BI endpoint URLs to mitigate SSRF."""
    parsed = urllib.parse.urlparse(raw_url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("BI endpoint URL must use http:// or https:// with a valid hostname")

    allow_private = os.getenv("ALLOW_PRIVATE_BI_ENDPOINTS", "").lower() == "true"
    if not allow_private:
        try:
            addr_infos = socket.getaddrinfo(parsed.hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
        except socket.gaierror as exc:
            raise ValueError(f"Could not resolve BI endpoint host: {exc}") from exc

        for info in addr_infos:
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved or ip.is_unspecified:
                raise ValueError("BI endpoint URL resolves to a disallowed private or internal IP address")

    return urllib.parse.urlunparse(parsed)


def _fetch_safe_bi_json(raw_url: str, timeout: int = 10) -> Any:
    safe_url = _validate_bi_endpoint_url(raw_url)
    headers = {"User-Agent": "Dequa-BIValidationEngine/1.0", "Accept": "application/json"}
    req = urllib.request.Request(safe_url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # nosec B310
        if resp.status == 200:
            return json.loads(resp.read().decode("utf-8"))
    return None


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
    connection_id: Optional[int] = None
    warehouse_query: Optional[str] = None
    warehouse_data: Optional[List[Dict[str, Any]]] = None
    bi_data: Optional[List[Dict[str, Any]]] = None
    bi_endpoint_url: Optional[str] = None
    metrics_mapping: List[Dict[str, Any]] = Field(default_factory=list)
    dimension_cols: List[str] = Field(default_factory=lambda: ["date"])
    default_tolerance_pct: float = 1.0


class BIReportConfigUpdate(BaseModel):
    name: Optional[str] = None
    bi_tool: Optional[str] = None
    connection_id: Optional[int] = None
    warehouse_table_or_query: Optional[str] = None
    bi_endpoint_url: Optional[str] = None
    bi_query_payload: Optional[Dict[str, Any]] = None
    metrics_mapping: Optional[List[Dict[str, Any]]] = None
    dimension_cols: Optional[List[str]] = None
    enabled: Optional[bool] = None
    schedule_cron: Optional[str] = None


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


@router.get("/configs/{config_id}")
def get_bi_config(
    config_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Get a specific BI Report Validation configuration.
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
    return config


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
        enabled=True,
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


@router.put("/configs/{config_id}")
def update_bi_config(
    config_id: int,
    payload: BIReportConfigUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Update an existing BI Report Validation configuration.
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

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(config, field, value)

    db.commit()
    db.refresh(config)
    return config


@router.delete("/configs/{config_id}")
def delete_bi_config(
    config_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Delete a BI Report Validation configuration.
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

    db.delete(config)
    db.commit()
    return {"message": f"BI Validation configuration {config_id} deleted successfully"}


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
    db: Session = Depends(get_db),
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
            {"name": "revenue", "label": "Total Revenue ($)", "warehouse_col": "revenue", "bi_col": "revenue", "tolerance_pct": request.default_tolerance_pct},
            {"name": "orders", "label": "Order Volume", "warehouse_col": "orders", "bi_col": "orders", "tolerance_pct": request.default_tolerance_pct / 2},
            {"name": "active_users", "label": "Active Users", "warehouse_col": "active_users", "bi_col": "active_users", "tolerance_pct": request.default_tolerance_pct * 2},
        ]
    else:
        for m in metrics:
            if "tolerance_pct" not in m or m.get("tolerance_pct") is None:
                m["tolerance_pct"] = request.default_tolerance_pct

    if not wh_data and request.connection_id:
        try:
            connection = db.query(models.DataConnection).filter(models.DataConnection.id == request.connection_id).first()
            if connection:
                from app.services.schema_extractor import get_sqlalchemy_url, ssh_tunnel_context
                from sqlalchemy import create_engine, text

                details = connection.connection_details or {}
                with ssh_tunnel_context(connection.type, details) as local_port:
                    conn_str = get_sqlalchemy_url(connection.type, details, local_port=local_port)
                    engine = create_engine(conn_str, pool_pre_ping=True)

                    query_str = (request.warehouse_query or "").strip()
                    if not query_str:
                        query_str = "SELECT 1"
                    if not query_str.lower().startswith("select"):
                        query_str = f"SELECT * FROM {query_str} LIMIT 1000"

                    from app.services.db_helper import assert_read_only_sql
                    assert_read_only_sql(query_str)
                    with engine.connect() as conn:
                        res = conn.execute(text(query_str))
                        cols = list(res.keys())
                        wh_data = [dict(zip(cols, row)) for row in res.fetchall()]
                    engine.dispose()
        except Exception as e:
            logger.warning(f"Live compare: Failed to query warehouse connection {request.connection_id}: {e}")

    if not bi_data and request.bi_endpoint_url:
        try:
            raw = _fetch_safe_bi_json(request.bi_endpoint_url, timeout=10)
            if isinstance(raw, list):
                bi_data = raw
            elif isinstance(raw, dict):
                bi_data = raw.get("data") or raw.get("value") or raw.get("rows") or [raw]
        except Exception as err:
            logger.warning(f"Live compare: BI endpoint fetch failed: {err}")

    if not wh_data or not bi_data:
        raise HTTPException(
            status_code=400,
            detail="Cannot run live comparison: Warehouse or BI dataset is not configured. Please set up a BI Validation rule with a valid Data Warehouse connection and BI endpoint."
        )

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


class AutoGenerateQueryRequest(BaseModel):
    bi_endpoint_url: Optional[str] = None
    connection_id: Optional[int] = None
    table_name: Optional[str] = None


@router.post("/auto-generate-query")
def auto_generate_query(
    req: AutoGenerateQueryRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Auto-detects BI endpoint / table schema and generates optimized SQL aggregation query,
    dimension column, and metric mapping.
    """
    bi_data = []
    detected_fields = []

    # 1. Fetch sample from BI Endpoint URL if provided
    if req.bi_endpoint_url:
        try:
            raw = _fetch_safe_bi_json(req.bi_endpoint_url, timeout=8)
            if isinstance(raw, list):
                bi_data = raw[:5]
            elif isinstance(raw, dict):
                bi_data = (raw.get("data") or raw.get("value") or raw.get("rows") or [raw])[:5]
        except Exception as err:
            logger.warning(f"Auto-generate query: BI endpoint fetch failed: {err}")

    if bi_data and isinstance(bi_data[0], dict):
        detected_fields = list(bi_data[0].keys())

    # 2. Determine best dimension key
    dimension = "id" if "id" in detected_fields else ("date" if "date" in detected_fields else ("name" if "name" in detected_fields else (detected_fields[0] if detected_fields else "date")))

    # 3. Detect numeric metrics
    numeric_cols = []
    if bi_data and isinstance(bi_data[0], dict):
        for k, v in bi_data[0].items():
            if isinstance(v, (int, float)) and not k.lower().endswith("id"):
                numeric_cols.append(k)

    # 4. Generate SQL query for target table
    tbl = req.table_name or "public.sample_test_bi"
    if detected_fields and not numeric_cols:
        select_cols = [f for f in detected_fields if isinstance(bi_data[0].get(f), (str, int)) and not isinstance(bi_data[0].get(f), (dict, list))][:5]
        if not select_cols:
            select_cols = ["id", "name"]
        auto_sql = f"SELECT {', '.join(select_cols)} FROM {tbl}"
    elif numeric_cols:
        aggregations = [f"SUM({col}) AS {col}" for col in numeric_cols]
        auto_sql = f"SELECT {dimension}, {', '.join(aggregations)}, COUNT(*) AS total_count FROM {tbl} GROUP BY 1 ORDER BY 1"
    else:
        auto_sql = f"SELECT * FROM {tbl}"

    return {
        "auto_sql": auto_sql,
        "suggested_dimension": dimension,
        "detected_fields": detected_fields,
        "numeric_metrics": numeric_cols,
        "summary": f"Auto-detected {len(detected_fields)} fields from BI dashboard ({', '.join(detected_fields[:4])}). Generated optimized SQL baseline."
    }


