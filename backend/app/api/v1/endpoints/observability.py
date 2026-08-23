from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime

from app.api.deps import get_db, get_current_user, get_current_environment_id
from app.database import models
from app.schemas.core import (
    TableObservabilityConfigCreate,
    TableObservabilityConfigBatchCreate,
    TableObservabilityConfigUpdate,
    TableObservabilityConfigResponse,
    TableRowCountLogResponse,
    TrendScheduleRequest,
    ConnectionSchemaObservabilityConfigCreate,
    ConnectionSchemaObservabilityConfigUpdate,
    ConnectionSchemaObservabilityConfigResponse,
    SchemaSnapshotResponse,
)

router = APIRouter()

@router.get("/summary")
def get_observability_summary(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
    environment_id: int = Depends(get_current_environment_id),
):
    """Return latest row-count + mini-sparkline for every config in one shot."""
    configs = (
        db.query(models.TableObservabilityConfig)
        .join(models.DataConnection)
        .filter(
            models.DataConnection.tenant_id == current_user.tenant_id,
            models.DataConnection.environment_id == environment_id,
        )
        .all()
    )

    # Collect all (connection_id, table_name) pairs from configs
    conn_table_pairs = list({(cfg.connection_id, cfg.table_name) for cfg in configs})

    # Fetch all relevant logs in one query, then group in Python (avoids N+1)
    logs_by_key: dict = {}
    if conn_table_pairs:
        # Build an OR filter for each (connection_id, table_name) pair
        from sqlalchemy import and_, or_, tuple_
        pair_filter = or_(
            *[
                and_(
                    models.TableRowCountLog.connection_id == conn_id,
                    models.TableRowCountLog.table_name == tbl,
                )
                for conn_id, tbl in conn_table_pairs
            ]
        )
        all_logs = (
            db.query(models.TableRowCountLog)
            .filter(pair_filter)
            .order_by(models.TableRowCountLog.measured_at.desc())
            .all()
        )
        # Keep only the 10 most-recent logs per (connection_id, table_name)
        for log in all_logs:
            key = (log.connection_id, log.table_name)
            bucket = logs_by_key.setdefault(key, [])
            if len(bucket) < 10:
                bucket.append(log)

    result = []
    for cfg in configs:
        logs_desc = logs_by_key.get((cfg.connection_id, cfg.table_name), [])
        logs_asc = list(reversed(logs_desc))  # chronological order for sparkline
        latest = logs_asc[-1].row_count if logs_asc else None
        avg = round(sum(l.row_count for l in logs_asc) / len(logs_asc), 1) if logs_asc else None
        change_pct = (
            round(((latest - avg) / avg) * 100, 1) if avg and latest is not None and avg > 0 else None
        )
        result.append({
            "config_id": cfg.id,
            "table_name": cfg.table_name,
            "connection_id": cfg.connection_id,
            "enabled": cfg.enabled,
            "max_drop_percent": cfg.max_drop_percent,
            "max_increase_percent": cfg.max_increase_percent,
            "last_run_at": cfg.last_run_at.isoformat() if cfg.last_run_at else None,
            "latest_count": latest,
            "avg_count": avg,
            "change_pct": change_pct,
            "sparkline": [l.row_count for l in logs_asc[-7:]],
            "last_measured_at": logs_asc[-1].measured_at.isoformat() if logs_asc else None,
        })
    return result


@router.get("/", response_model=List[TableObservabilityConfigResponse])
def get_observability_configs(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
    environment_id: int = Depends(get_current_environment_id),
):
    return (
        db.query(models.TableObservabilityConfig)
        .join(models.DataConnection, models.TableObservabilityConfig.connection_id == models.DataConnection.id)
        .filter(
            models.DataConnection.tenant_id == current_user.tenant_id,
            models.DataConnection.environment_id == environment_id,
        )
        .all()
    )

@router.post("/", response_model=TableObservabilityConfigResponse)
def create_observability_config(
    config: TableObservabilityConfigCreate, 
    db: Session = Depends(get_db), 
    current_user: models.User = Depends(get_current_user)
):
    conn = db.query(models.DataConnection).filter(
        models.DataConnection.id == config.connection_id,
        models.DataConnection.tenant_id == current_user.tenant_id
    ).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
        
    db_config = models.TableObservabilityConfig(**config.dict())
    db_config.tenant_id = current_user.tenant_id
    db.add(db_config)
    db.commit()
    db.refresh(db_config)
    return db_config

@router.post("/batch", response_model=List[TableObservabilityConfigResponse])
def create_observability_configs_batch(
    payload: TableObservabilityConfigBatchCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Create one observability config per table_name in a single transaction."""
    if not payload.table_names:
        raise HTTPException(status_code=422, detail="table_names must not be empty")

    conn = db.query(models.DataConnection).filter(
        models.DataConnection.id == payload.connection_id,
        models.DataConnection.tenant_id == current_user.tenant_id,
    ).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")

    base = payload.dict(exclude={"table_names"})
    created = []
    for table in payload.table_names:
        db_config = models.TableObservabilityConfig(**base, table_name=table)
        db_config.tenant_id = current_user.tenant_id
        db.add(db_config)
        created.append(db_config)

    db.commit()
    for cfg in created:
        db.refresh(cfg)
    return created


@router.put("/{config_id}", response_model=TableObservabilityConfigResponse)
def update_observability_config(
    config_id: int,
    config: TableObservabilityConfigUpdate, 
    db: Session = Depends(get_db), 
    current_user: models.User = Depends(get_current_user)
):
    db_config = db.query(models.TableObservabilityConfig).join(models.DataConnection).filter(
        models.TableObservabilityConfig.id == config_id,
        models.DataConnection.tenant_id == current_user.tenant_id
    ).first()
    if not db_config:
        raise HTTPException(status_code=404, detail="Config not found")
        
    update_data = config.dict(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_config, key, value)
        
    db.commit()
    db.refresh(db_config)
    return db_config

@router.delete("/{config_id}")
def delete_observability_config(
    config_id: int,
    db: Session = Depends(get_db), 
    current_user: models.User = Depends(get_current_user)
):
    db_config = db.query(models.TableObservabilityConfig).join(models.DataConnection).filter(
        models.TableObservabilityConfig.id == config_id,
        models.DataConnection.tenant_id == current_user.tenant_id
    ).first()
    if not db_config:
        raise HTTPException(status_code=404, detail="Config not found")
        
    db.delete(db_config)
    db.commit()
    return {"status": "success"}

@router.get("/{config_id}/logs", response_model=List[TableRowCountLogResponse])
def get_observability_logs(
    config_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    db_config = db.query(models.TableObservabilityConfig).join(models.DataConnection).filter(
        models.TableObservabilityConfig.id == config_id,
        models.DataConnection.tenant_id == current_user.tenant_id
    ).first()
    if not db_config:
        raise HTTPException(status_code=404, detail="Config not found")

    return db.query(models.TableRowCountLog).filter(
        models.TableRowCountLog.connection_id == db_config.connection_id,
        models.TableRowCountLog.table_name == db_config.table_name
    ).order_by(models.TableRowCountLog.measured_at.desc()).limit(30).all()


@router.post("/{config_id}/schedule", response_model=TableObservabilityConfigResponse)
def set_observability_schedule(
    config_id: int,
    payload: TrendScheduleRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    db_config = db.query(models.TableObservabilityConfig).join(models.DataConnection).filter(
        models.TableObservabilityConfig.id == config_id,
        models.DataConnection.tenant_id == current_user.tenant_id,
    ).first()
    if not db_config:
        raise HTTPException(status_code=404, detail="Config not found")

    db_config.schedule_cron = payload.schedule_cron
    db_config.schedule_enabled = payload.schedule_enabled

    # Wire into APScheduler
    from app.services.scheduler_service import SchedulerService
    if payload.schedule_enabled and payload.schedule_cron:
        next_run = SchedulerService.schedule_trend(
            config_id=db_config.id,
            table_name=db_config.table_name,
            schedule_cron=payload.schedule_cron,
            tenant_id=current_user.tenant_id,
        )
        db_config.next_run_at = next_run
    else:
        SchedulerService.unschedule_trend(db_config.id)
        db_config.next_run_at = None

    db.commit()
    db.refresh(db_config)
    return db_config


@router.post("/{config_id}/run-now")
def run_observability_now(
    config_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    db_config = db.query(models.TableObservabilityConfig).join(models.DataConnection).filter(
        models.TableObservabilityConfig.id == config_id,
        models.DataConnection.tenant_id == current_user.tenant_id,
    ).first()
    if not db_config:
        raise HTTPException(status_code=404, detail="Config not found")

    def _run():
        from app.database.session import SessionLocal
        from app.services.observability import run_observability_check_for_table
        _db = SessionLocal()
        try:
            cfg = _db.query(models.TableObservabilityConfig).filter(
                models.TableObservabilityConfig.id == config_id
            ).first()
            if cfg:
                run_observability_check_for_table(_db, cfg, force=True)
                cfg.last_run_at = datetime.utcnow()
                _db.commit()
        except Exception:
            import logging
            logging.getLogger(__name__).exception("run-now failed for config %d", config_id)
        finally:
            _db.close()

    background_tasks.add_task(_run)
    return {"status": "triggered", "config_id": config_id}


@router.get("/schema-configs", response_model=List[ConnectionSchemaObservabilityConfigResponse])
def get_all_schema_configs(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
    environment_id: int = Depends(get_current_environment_id),
):
    return (
        db.query(models.ConnectionSchemaObservabilityConfig)
        .join(models.DataConnection, models.ConnectionSchemaObservabilityConfig.connection_id == models.DataConnection.id)
        .filter(
            models.ConnectionSchemaObservabilityConfig.tenant_id == current_user.tenant_id,
            models.DataConnection.environment_id == environment_id,
        )
        .all()
    )


@router.get("/schema-config/{connection_id}", response_model=ConnectionSchemaObservabilityConfigResponse)
def get_schema_observability_config(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    conn = db.query(models.DataConnection).filter(
        models.DataConnection.id == connection_id,
        models.DataConnection.tenant_id == current_user.tenant_id
    ).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")

    cfg = db.query(models.ConnectionSchemaObservabilityConfig).filter(
        models.ConnectionSchemaObservabilityConfig.connection_id == connection_id,
        models.ConnectionSchemaObservabilityConfig.tenant_id == current_user.tenant_id
    ).first()

    if not cfg:
        cfg = models.ConnectionSchemaObservabilityConfig(
            connection_id=connection_id,
            enabled=False,
            schedule_cron="0 9 * * *",
            schedule_enabled=False,
            tenant_id=current_user.tenant_id
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)

    return cfg


@router.put("/schema-config/{config_id}", response_model=ConnectionSchemaObservabilityConfigResponse)
def update_schema_observability_config(
    config_id: int,
    config: ConnectionSchemaObservabilityConfigUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    db_config = db.query(models.ConnectionSchemaObservabilityConfig).filter(
        models.ConnectionSchemaObservabilityConfig.id == config_id,
        models.ConnectionSchemaObservabilityConfig.tenant_id == current_user.tenant_id
    ).first()
    if not db_config:
        raise HTTPException(status_code=404, detail="Config not found")

    update_data = config.dict(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_config, key, value)

    db.commit()
    db.refresh(db_config)
    return db_config


@router.post("/schema-config/{config_id}/schedule", response_model=ConnectionSchemaObservabilityConfigResponse)
def set_schema_observability_schedule(
    config_id: int,
    payload: TrendScheduleRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    db_config = db.query(models.ConnectionSchemaObservabilityConfig).filter(
        models.ConnectionSchemaObservabilityConfig.id == config_id,
        models.ConnectionSchemaObservabilityConfig.tenant_id == current_user.tenant_id
    ).first()
    if not db_config:
        raise HTTPException(status_code=404, detail="Config not found")

    db_config.schedule_cron = payload.schedule_cron
    db_config.schedule_enabled = payload.schedule_enabled

    from app.services.scheduler_service import SchedulerService
    if payload.schedule_enabled and payload.schedule_cron:
        connection_name = db_config.connection.name if db_config.connection else f"ID: {db_config.connection_id}"
        next_run = SchedulerService.schedule_schema_drift(
            config_id=db_config.id,
            connection_name=connection_name,
            schedule_cron=payload.schedule_cron,
            tenant_id=current_user.tenant_id
        )
        db_config.next_run_at = next_run
    else:
        SchedulerService.unschedule_schema_drift(db_config.id)
        db_config.next_run_at = None

    db.commit()
    db.refresh(db_config)
    return db_config


@router.post("/schema-config/{config_id}/run-now")
def run_schema_observability_now(
    config_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    db_config = db.query(models.ConnectionSchemaObservabilityConfig).filter(
        models.ConnectionSchemaObservabilityConfig.id == config_id,
        models.ConnectionSchemaObservabilityConfig.tenant_id == current_user.tenant_id
    ).first()
    if not db_config:
        raise HTTPException(status_code=404, detail="Config not found")

    def _run_schema():
        from app.database.session import SessionLocal
        from app.services.schema_observability import run_schema_drift_check
        _db = SessionLocal()
        try:
            cfg = _db.query(models.ConnectionSchemaObservabilityConfig).filter(
                models.ConnectionSchemaObservabilityConfig.id == config_id
            ).first()
            if cfg:
                run_schema_drift_check(_db, cfg, force=True)
                cfg.last_run_at = datetime.utcnow()
                _db.commit()
        except Exception:
            import logging
            logging.getLogger(__name__).exception("Schema run-now failed for config %d", config_id)
        finally:
            _db.close()

    background_tasks.add_task(_run_schema)
    return {"status": "triggered", "config_id": config_id}


@router.get("/schema-config/{connection_id}/alerts")
def get_schema_observability_alerts(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    conn = db.query(models.DataConnection).filter(
        models.DataConnection.id == connection_id,
        models.DataConnection.tenant_id == current_user.tenant_id
    ).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")

    return (
        db.query(models.AlertFeed)
        .filter(
            models.AlertFeed.tenant_id == current_user.tenant_id,
            models.AlertFeed.pipeline_name == f"Connection: {conn.name}"
        )
        .order_by(models.AlertFeed.created_at.desc())
        .all()
    )
