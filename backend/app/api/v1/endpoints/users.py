from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from app.database.session import get_db
from app.database import models
from app.schemas import core as schemas
from app.api import deps
from app.core import security
from pydantic import BaseModel

router = APIRouter()

# Schema for user update
class UserUpdate(BaseModel):
    email: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None
    password: Optional[str] = None

def verify_admin_privilege(current_user: models.User = Depends(deps.get_current_active_user)):
    """
    Assert that the current user has superadmin or tenant_admin privileges.
    """
    if current_user.role not in [models.RoleEnum.SUPERADMIN, models.RoleEnum.TENANT_ADMIN]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operation not permitted. Only administrative roles can access this."
        )
    return current_user

@router.get("/me", response_model=schemas.UserResponse)
def get_user_me(current_user: models.User = Depends(deps.get_current_active_user)):
    """
    Retrieve the current logged-in user profile info.
    """
    return current_user

@router.get("/", response_model=List[schemas.UserResponse])
def list_users(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_admin_privilege)
):
    """
    Retrieve all users supporting pagination. Admin only.
    For Tenant Admins, we isolate to their own tenant_id.
    """
    if current_user.role == models.RoleEnum.SUPERADMIN:
        return db.query(models.User).offset(skip).limit(limit).all()
    else:
        return db.query(models.User).filter(
            models.User.tenant_id == current_user.tenant_id
        ).offset(skip).limit(limit).all()

@router.post("/", response_model=schemas.UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    user_in: schemas.UserCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_admin_privilege)
):
    """
    Provision a new user account. Admin only.
    """
    # Enforce tenant isolation for tenant_admins
    tenant_id = user_in.tenant_id
    if current_user.role != models.RoleEnum.SUPERADMIN:
        tenant_id = current_user.tenant_id

    # Enforce user limit quota
    deps.enforce_user_quota(db, tenant_id)

    # Check duplicate email
    existing_user = db.query(models.User).filter(models.User.email == user_in.email).first()
    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="A user with this email address already exists."
        )

    # Resolve RoleEnum value
    try:
        db_role = models.RoleEnum(user_in.role.lower())
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid role. Choices are: {[r.value for r in models.RoleEnum]}"
        )

    db_user = models.User(
        email=user_in.email,
        hashed_password=security.get_password_hash(user_in.password),
        role=db_role,
        is_active=user_in.is_active,
        tenant_id=tenant_id
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

@router.put("/{user_id}", response_model=schemas.UserResponse)
def update_user(
    user_id: int,
    user_in: UserUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_admin_privilege)
):
    """
    Modify an existing user's credentials or status. Admin only.
    """
    db_user = db.query(models.User).filter(models.User.id == user_id).first()
    if not db_user:
        raise HTTPException(status_code=404, detail="User account not found.")

    # Enforce tenant boundary unless superadmin
    if current_user.role != models.RoleEnum.SUPERADMIN and db_user.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=403, detail="Not authorized to edit users outside your tenant.")

    if user_in.email is not None:
        # Check duplicate
        dup = db.query(models.User).filter(models.User.email == user_in.email, models.User.id != user_id).first()
        if dup:
            raise HTTPException(status_code=400, detail="This email is already registered to another account.")
        db_user.email = user_in.email

    if user_in.role is not None:
        try:
            new_role = models.RoleEnum(user_in.role.lower())
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid role string.")
        if new_role != db_user.role:
            db.add(models.GlobalAuditLog(
                tenant_id=db_user.tenant_id,
                entity_type="user",
                entity_id=db_user.id,
                action="role_change",
                actor_email=current_user.email,
                changes={"email": db_user.email, "before": db_user.role.value, "after": new_role.value},
            ))
        db_user.role = new_role

    if user_in.is_active is not None:
        if user_in.is_active is True and not db_user.is_active:
            deps.enforce_user_quota(db, db_user.tenant_id)
            if db_user.approval_requested_at:
                db.add(models.GlobalAuditLog(
                    tenant_id=db_user.tenant_id,
                    entity_type="user",
                    entity_id=db_user.id,
                    action="access_request_approved",
                    actor_email=current_user.email,
                    changes={"email": db_user.email},
                ))
        db_user.is_active = user_in.is_active

    if user_in.password is not None and user_in.password.strip() != "":
        db_user.hashed_password = security.get_password_hash(user_in.password)

    db.commit()
    db.refresh(db_user)
    return db_user

@router.delete("/{user_id:int}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_admin_privilege)
):
    """
    Delete a user account. Admin only.
    """
    db_user = db.query(models.User).filter(models.User.id == user_id).first()
    if not db_user:
        raise HTTPException(status_code=404, detail="User account not found.")

    # Enforce tenant boundary unless superadmin
    if current_user.role != models.RoleEnum.SUPERADMIN and db_user.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=403, detail="Not authorized to delete users outside your tenant.")

    db.add(models.GlobalAuditLog(
        tenant_id=db_user.tenant_id,
        entity_type="user",
        entity_id=db_user.id,
        action="delete",
        actor_email=current_user.email,
        changes={"email": db_user.email, "role": db_user.role.value},
    ))
    db.delete(db_user)
    db.commit()
    return None


class EnvironmentPermissionUpdate(BaseModel):
    environment_id: int
    role: str


class UserEnvironmentPermissionsUpdate(BaseModel):
    permissions: List[EnvironmentPermissionUpdate]


@router.get("/{user_id}/environment-permissions")
def get_user_environment_permissions(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_admin_privilege)
):
    db_user = db.query(models.User).filter(models.User.id == user_id).first()
    if not db_user:
        raise HTTPException(status_code=404, detail="User account not found.")

    if current_user.role != models.RoleEnum.SUPERADMIN and db_user.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=403, detail="Not authorized.")

    envs = db.query(models.Environment).filter(
        models.Environment.tenant_id == db_user.tenant_id
    ).all()

    perms = db.query(models.UserEnvironmentPermission).filter(
        models.UserEnvironmentPermission.user_id == user_id,
        models.UserEnvironmentPermission.tenant_id == db_user.tenant_id
    ).all()
    perm_map = {p.environment_id: p.role.value if hasattr(p.role, 'value') else str(p.role) for p in perms}

    result = []
    for env in envs:
        result.append({
            "environment_id": env.id,
            "environment_name": env.label,
            "role": perm_map.get(env.id, "viewer" if db_user.role.value == "viewer" else "none")
        })
    return result


@router.post("/{user_id}/environment-permissions")
def update_user_environment_permissions(
    user_id: int,
    payload: UserEnvironmentPermissionsUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_admin_privilege)
):
    db_user = db.query(models.User).filter(models.User.id == user_id).first()
    if not db_user:
        raise HTTPException(status_code=404, detail="User account not found.")

    if current_user.role != models.RoleEnum.SUPERADMIN and db_user.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=403, detail="Not authorized.")

    db.query(models.UserEnvironmentPermission).filter(
        models.UserEnvironmentPermission.user_id == user_id,
        models.UserEnvironmentPermission.tenant_id == db_user.tenant_id
    ).delete()

    for p in payload.permissions:
        try:
            role_enum = models.EnvironmentRoleEnum(p.role.lower())
        except ValueError:
            raise HTTPException(status_code=400, detail=f"Invalid environment role: {p.role}")

        db_perm = models.UserEnvironmentPermission(
            tenant_id=db_user.tenant_id,
            user_id=user_id,
            environment_id=p.environment_id,
            role=role_enum
        )
        db.add(db_perm)

    db.commit()
    return {"detail": "Environment permissions updated successfully"}
