from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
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
