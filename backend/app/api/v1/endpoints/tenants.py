from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.database.session import get_db
from app.database import models
from app.schemas import core as schemas
from app.api import deps

router = APIRouter()

@router.post("/", response_model=schemas.TenantResponse)
def create_tenant(tenant: schemas.TenantCreate, db: Session = Depends(get_db), current_user: models.User = Depends(deps.get_current_active_user)):
    """
    Create a new SaaS Tenant. 
    Protected route: Only logged in users (SuperAdmins in practice) can hit this.
    """
    # Note: In a production app, we would add: if current_user.role != RoleEnum.SUPERADMIN: raise HTTPException(...)
    db_tenant = models.Tenant(**tenant.model_dump())
    db.add(db_tenant)
    db.commit()
    db.refresh(db_tenant)
    return db_tenant

@router.get("/", response_model=List[schemas.TenantResponse])
def read_tenants(skip: int = 0, limit: int = 100, db: Session = Depends(get_db), current_user: models.User = Depends(deps.get_current_active_user)):
    """
    Retrieve all tenants. Protected route.
    """
    return db.query(models.Tenant).offset(skip).limit(limit).all()
