from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List

from app.api.deps import get_db, get_current_user
from app.database import models
from app.schemas.core import (
    TableObservabilityConfigCreate, 
    TableObservabilityConfigUpdate, 
    TableObservabilityConfigResponse,
    TableRowCountLogResponse
)

router = APIRouter()

@router.get("/", response_model=List[TableObservabilityConfigResponse])
def get_observability_configs(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    return db.query(models.TableObservabilityConfig).filter(
        models.DataConnection.tenant_id == current_user.tenant_id,
        models.TableObservabilityConfig.connection_id == models.DataConnection.id
    ).all()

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
