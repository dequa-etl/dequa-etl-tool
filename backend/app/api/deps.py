from datetime import datetime
from fastapi import Depends, HTTPException, Security, status, Request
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
    request: Request,
    db: Session = Depends(get_db),
    token: str = Depends(oauth2_scheme),
) -> models.User:
    internal_key = request.headers.get("X-API-Key") or request.headers.get("X-Aegis-Internal-Key")
    if internal_key and internal_key == settings.SECRET_KEY:
        # Internal system call: bypass token validation and return the first active admin/user
        user = db.query(models.User).filter(models.User.is_active == True).first()
        if user:
            return user
        raise HTTPException(status_code=404, detail="No active system user found")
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
