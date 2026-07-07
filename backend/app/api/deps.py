from datetime import datetime
from typing import Optional
from fastapi import Depends, Header, HTTPException, Security, status
from fastapi.security import OAuth2PasswordBearer, APIKeyHeader
from jose import jwt, JWTError
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core import security as sec
from app.database import models
from app.database.session import get_db

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_STR}/auth/login", auto_error=False)
api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


# ---------------------------------------------------------------------------
# JWT auth
# ---------------------------------------------------------------------------

def get_current_user(
    db: Session = Depends(get_db),
    token: str = Depends(oauth2_scheme),
) -> models.User:
    if not token:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Could not validate credentials")
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
        if payload.get("type") != "access":
            raise JWTError("wrong token type")
        token_data = payload.get("sub")
    except (JWTError, ValidationError):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Could not validate credentials")

    user = db.query(models.User).filter(models.User.id == token_data).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


def get_current_active_user(current_user: models.User = Depends(get_current_user)) -> models.User:
    if not current_user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    return current_user


def require_admin(current_user: models.User = Depends(get_current_active_user)) -> models.User:
    if current_user.role not in (models.RoleEnum.SUPERADMIN, models.RoleEnum.TENANT_ADMIN):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operation not permitted. Administrative privileges required."
        )
    return current_user


def require_data_engineer(current_user: models.User = Depends(get_current_active_user)) -> models.User:
    if current_user.role == models.RoleEnum.VIEWER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operation not permitted. Viewers cannot perform write or execution tasks."
        )
    return current_user



# ---------------------------------------------------------------------------
# API-key auth
# ---------------------------------------------------------------------------

def _resolve_api_key(raw_key: str, db: Session) -> models.User:
    key_hash = sec.hash_token(raw_key)
    db_key = db.query(models.ApiKey).filter(
        models.ApiKey.key_hash == key_hash,
        models.ApiKey.is_active == True,
    ).first()
    if not db_key:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid API key")
    if db_key.expires_at and db_key.expires_at < datetime.utcnow():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="API key has expired")
    # Touch last_used_at (best effort — no commit needed immediately)
    db_key.last_used_at = datetime.utcnow()
    db.commit()
    user = db.query(models.User).filter(models.User.id == db_key.user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account inactive")
    return user


def get_current_user_flexible(
    db: Session = Depends(get_db),
    jwt_token: str = Depends(oauth2_scheme),
    raw_api_key: str = Security(api_key_header),
) -> models.User:
    """
    Accept either a Bearer JWT or an X-API-Key header.
    Used on endpoints that should support both interactive and programmatic access.
    """
    if raw_api_key:
        return _resolve_api_key(raw_api_key, db)
    if jwt_token:
        try:
            payload = jwt.decode(jwt_token, settings.SECRET_KEY, algorithms=["HS256"])
            if payload.get("type") != "access":
                raise JWTError()
            user = db.query(models.User).filter(models.User.id == payload["sub"]).first()
            if user and user.is_active:
                return user
        except (JWTError, ValidationError):
            pass
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")


# ---------------------------------------------------------------------------
# Tenant ownership helpers
# ---------------------------------------------------------------------------

def require_tenant_access(tenant_id: int, current_user: models.User) -> None:
    if current_user.role == models.RoleEnum.SUPERADMIN:
        return
    if current_user.tenant_id != tenant_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access to this tenant's resources is not permitted.",
        )


def require_resource_tenant(resource_tenant_id: int, current_user: models.User) -> None:
    if current_user.role == models.RoleEnum.SUPERADMIN:
        return
    if resource_tenant_id != current_user.tenant_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this resource.",
        )


# ---------------------------------------------------------------------------
# Environment scoping
# ---------------------------------------------------------------------------

def get_or_create_default_environment(db: Session, tenant_id: int) -> models.Environment:
    """Return the tenant's default environment, creating a 'Production' one if missing."""
    env = db.query(models.Environment).filter(
        models.Environment.tenant_id == tenant_id,
        models.Environment.is_default == True,
    ).first()
    if env:
        return env
    env = models.Environment(
        tenant_id=tenant_id,
        name="production",
        label="Production",
        color="blue",
        is_prod=True,
        is_default=True,
    )
    db.add(env)
    db.commit()
    db.refresh(env)
    return env


def get_current_environment_id(
    x_environment_id: Optional[int] = Header(None, alias="X-Environment-Id"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_active_user),
) -> int:
    """Resolve the environment the request is scoped to: the caller-selected
    X-Environment-Id header if it belongs to their tenant, else the tenant default."""
    if x_environment_id is not None:
        env = db.query(models.Environment).filter(
            models.Environment.id == x_environment_id,
            models.Environment.tenant_id == current_user.tenant_id,
        ).first()
        if not env:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid environment selected.")
        return env.id
    return get_or_create_default_environment(db, current_user.tenant_id).id


def get_environment_role(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_active_user),
    environment_id: int = Depends(get_current_environment_id),
) -> models.EnvironmentRoleEnum:
    """Resolve the environment-specific role of the current user."""
    user_role_str = current_user.role.value if hasattr(current_user.role, 'value') else str(current_user.role)
    if user_role_str in ("superadmin", "tenant_admin"):
        return models.EnvironmentRoleEnum.ADMIN

    perm = db.query(models.UserEnvironmentPermission).filter(
        models.UserEnvironmentPermission.user_id == current_user.id,
        models.UserEnvironmentPermission.environment_id == environment_id,
        models.UserEnvironmentPermission.tenant_id == current_user.tenant_id,
    ).first()

    if perm:
        return perm.role

    if user_role_str == "viewer":
        return models.EnvironmentRoleEnum.VIEWER

    return models.EnvironmentRoleEnum.NONE


def require_environment_view_access(
    role: models.EnvironmentRoleEnum = Depends(get_environment_role),
) -> None:
    role_val = role.value if hasattr(role, 'value') else str(role)
    if role_val == "none":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this environment.",
        )


def require_environment_write_access(
    role: models.EnvironmentRoleEnum = Depends(get_environment_role),
) -> None:
    role_val = role.value if hasattr(role, 'value') else str(role)
    if role_val not in ("engineer", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have write access to this environment.",
        )


# ---------------------------------------------------------------------------
# E12 — Tiered Tenant Quotas
# ---------------------------------------------------------------------------

# Quota limits per subscription tier
TIER_QUOTAS = {
    "free":       {"max_pipelines": 3,  "max_connections": 3,  "max_users": 4,  "max_jobs_per_day": 10},
    "starter":    {"max_pipelines": 10, "max_connections": 10, "max_users": 15, "max_jobs_per_day": 50},
    "pro":        {"max_pipelines": 50, "max_connections": 50, "max_users": 50, "max_jobs_per_day": 500},
    "enterprise": {"max_pipelines": -1, "max_connections": -1, "max_users": -1, "max_jobs_per_day": -1},  # unlimited
}


def get_tier_quotas(tier: str) -> dict:
    """Return quota dict for the given tier (defaults to free)."""
    return TIER_QUOTAS.get(tier or "free", TIER_QUOTAS["free"])


def enforce_pipeline_quota(db: Session, tenant_id: int) -> None:
    """Raise 403 if the tenant has reached their pipeline limit."""
    tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    quotas = get_tier_quotas(tenant.subscription_tier)
    max_pipes = quotas["max_pipelines"]
    if max_pipes == -1:
        return  # unlimited

    current_count = (
        db.query(models.Pipeline)
        .filter(models.Pipeline.tenant_id == tenant_id, models.Pipeline.is_deleted == False)
        .count()
    )
    if current_count >= max_pipes:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Pipeline limit reached. Your '{tenant.subscription_tier}' plan allows up to {max_pipes} pipelines. "
                   f"Upgrade your subscription to create more.",
        )


def enforce_connection_quota(db: Session, tenant_id: int) -> None:
    """Raise 403 if the tenant has reached their connection limit."""
    tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    quotas = get_tier_quotas(tenant.subscription_tier)
    max_conns = quotas["max_connections"]
    if max_conns == -1:
        return  # unlimited

    current_count = (
        db.query(models.DataConnection)
        .filter(models.DataConnection.tenant_id == tenant_id, models.DataConnection.is_deleted == False)
        .count()
    )
    if current_count >= max_conns:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Connection limit reached. Your '{tenant.subscription_tier}' plan allows up to {max_conns} connections. "
                   f"Upgrade your subscription to create more.",
        )


def enforce_daily_job_quota(db: Session, tenant_id: int) -> None:
    """Raise 403 if the tenant has exceeded their daily job execution quota."""
    tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    quotas = get_tier_quotas(tenant.subscription_tier)
    max_jobs = quotas["max_jobs_per_day"]
    if max_jobs == -1:
        return  # unlimited

    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    jobs_today = (
        db.query(models.ValidationJob)
        .filter(
            models.ValidationJob.tenant_id == tenant_id,
            models.ValidationJob.started_at >= today_start,
        )
        .count()
    )
    if jobs_today >= max_jobs:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Daily job limit reached ({max_jobs} per day on '{tenant.subscription_tier}' plan). "
                   f"Try again tomorrow or upgrade your subscription.",
        )


def enforce_user_quota(db: Session, tenant_id: int) -> None:
    """Raise 403 if the tenant has reached their user limit."""
    tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    # If the license_max_users is configured, we enforce it.
    # Otherwise, fall back to subscription tier quota.
    if tenant.license_max_users is not None:
        max_users = tenant.license_max_users
    else:
        quotas = get_tier_quotas(tenant.subscription_tier)
        max_users = quotas["max_users"]

    if max_users == -1:
        return  # unlimited

    current_count = (
        db.query(models.User)
        .filter(models.User.tenant_id == tenant_id, models.User.is_active == True)
        .count()
    )
    if current_count >= max_users:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User limit reached. Please reach out to admin to increase the user limit.",
        )
