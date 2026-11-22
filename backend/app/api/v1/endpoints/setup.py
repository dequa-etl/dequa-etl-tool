from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timezone, timedelta
from app.api import deps
from app.database import models
from app.core.security import get_password_hash

TRIAL_DAYS = 30

router = APIRouter()


class SetupInitRequest(BaseModel):
    org_name: str
    admin_email: str
    admin_password: str
    admin_full_name: str


@router.get("/status")
def get_setup_status(db: Session = Depends(deps.get_db)):
    """No auth required — check if first-boot setup is needed."""
    from app.core.config import settings
    tenant_count = db.query(models.Tenant).count()
    user_count = db.query(models.User).count()
    is_configured = tenant_count > 0 and user_count > 0
    return {
        "is_configured": is_configured,
        "needs_setup": not is_configured,
        "deployment_mode": settings.DEPLOYMENT_MODE
    }


@router.post("/initialize")
def initialize_setup(body: SetupInitRequest, db: Session = Depends(deps.get_db)):
    """Create first tenant and admin user. No auth required. Locked after first use."""
    if db.query(models.Tenant).count() > 0:
        raise HTTPException(status_code=400, detail="Setup already completed")
    if len(body.admin_password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")

    # Create tenant with 30-day trial
    trial_expiry = datetime.now(tz=timezone.utc) + timedelta(days=TRIAL_DAYS)
    tenant = models.Tenant(
        name=body.org_name,
        license_tier='trial',
        license_max_users=4,
        license_expires_at=trial_expiry,
    )
    db.add(tenant)
    db.flush()

    # Create superadmin user — User model has no full_name/username field
    user = models.User(
        email=body.admin_email,
        hashed_password=get_password_hash(body.admin_password),
        tenant_id=tenant.id,
        is_active=True,
        role=models.RoleEnum.SUPERADMIN,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return {"message": "Setup complete. You can now log in.", "admin_email": user.email}


class SeedDemoRequest(BaseModel):
    tenant_id: Optional[int] = 1
    reset_existing: bool = False


@router.post("/seed-demo")
def seed_demo_endpoint(body: Optional[SeedDemoRequest] = None, db: Session = Depends(deps.get_db)):
    """One-click enterprise demo environment seeder.
    Populates 3 connections, 5 pipelines, 15 validation runs, 2 incidents, 2 contracts,
    50 catalog tables, 300 columns, 10 PII columns, 1 CDC connector, and sample audit logs.
    """
    from scripts.seed_demo_environment import seed_demo_environment
    t_id = body.tenant_id if body and body.tenant_id else 1
    reset_existing = body.reset_existing if body else False
    try:
        res = seed_demo_environment(tenant_id=t_id, reset_existing=reset_existing)
        return res
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to seed demo environment: {exc}")

