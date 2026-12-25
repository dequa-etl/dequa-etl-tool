from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from app.api import deps
from app.database import models
from app.database.session import get_db
from app.services.license_service import validate_license_key
from pydantic import BaseModel

router = APIRouter()


class LicenseActivateRequest(BaseModel):
    license_key: str


@router.get("/status")
def get_license_status(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    tenant = db.query(models.Tenant).filter(models.Tenant.id == current_user.tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
    if not tenant.license_key:
        # Lazy-initialize trial expiry for tenants created before the license system
        if tenant.license_expires_at is None:
            from datetime import timedelta
            tenant.license_expires_at = datetime.now(tz=timezone.utc) + timedelta(days=30)
            tenant.license_tier = tenant.license_tier or 'trial'
            tenant.license_max_users = tenant.license_max_users or 4
            db.commit()
            db.refresh(tenant)
        expires_at = tenant.license_expires_at
        expires_at_aware = expires_at.replace(tzinfo=timezone.utc) if expires_at.tzinfo is None else expires_at
        days_remaining = max(0, (expires_at_aware - datetime.now(tz=timezone.utc)).days)
        return {
            "is_valid": True,
            "tier": tenant.license_tier or "trial",
            "max_users": tenant.license_max_users or 4,
            "expires_at": expires_at_aware.isoformat(),
            "days_remaining": days_remaining,
            "customer_name": None,
            "license_key_preview": None,
        }
    result = validate_license_key(tenant.license_key)
    days_remaining = None
    if result.get("expires_at"):
        delta = result["expires_at"] - datetime.now(tz=timezone.utc)
        days_remaining = max(0, delta.days)
    return {
        "is_valid": result["is_valid"],
        "tier": tenant.license_tier or "trial",
        "max_users": tenant.license_max_users or 4,
        "expires_at": result["expires_at"].isoformat() if result.get("expires_at") else None,
        "days_remaining": days_remaining,
        "customer_name": tenant.license_customer_name,
        "license_key_preview": tenant.license_key[:12] + "..." if tenant.license_key else None,
    }


@router.post("/activate")
def activate_license(
    body: LicenseActivateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    if current_user.role not in (models.RoleEnum.SUPERADMIN, models.RoleEnum.TENANT_ADMIN):
        raise HTTPException(status_code=403, detail="Only admins can activate licenses")
    result = validate_license_key(body.license_key)
    if not result["is_valid"]:
        raise HTTPException(status_code=400, detail=result["error"])
    tenant = db.query(models.Tenant).filter(models.Tenant.id == current_user.tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
    tenant.license_key = body.license_key.strip().upper()
    tenant.license_tier = result["tier"]
    tenant.license_expires_at = result["expires_at"]
    tenant.license_max_users = result["max_users"]
    db.commit()
    try:
        from app.main import _LICENSE_CACHE
        _LICENSE_CACHE.pop(tenant.id, None)
    except Exception:
        pass
    return {
        "message": "License activated successfully",
        "tier": result["tier"],
        "max_users": result["max_users"],
    }
