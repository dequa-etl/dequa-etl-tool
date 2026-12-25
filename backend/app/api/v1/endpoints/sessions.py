from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session as DBSession

from app.database.session import get_db
from app.database import models
from app.api import deps
from app.services import session_service

router = APIRouter()


@router.get("/sessions")
def list_sessions(
    db: DBSession = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """List all active (non-revoked) sessions for the current user."""
    sessions = session_service.list_active_sessions(db, current_user)
    return sessions


@router.delete("/sessions/{session_id}")
def revoke_session(
    session_id: str,
    db: DBSession = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Revoke a single session by ID. Cannot revoke the current session."""
    ok = session_service.revoke_session(db, current_user, session_id)
    if not ok:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Session not found or cannot revoke the current session.")
    return {"detail": "Session revoked successfully."}


@router.delete("/sessions")
def revoke_all_sessions(
    db: DBSession = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Revoke all sessions except the current one."""
    count = session_service.revoke_all_other_sessions(db, current_user)
    return {"detail": f"{count} session(s) revoked.", "revoked_count": count}
