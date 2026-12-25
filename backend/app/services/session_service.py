import logging
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy.orm import Session as DBSession

from app.database import models

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# User-Agent parsing (lightweight — no external dependency)
# ---------------------------------------------------------------------------

_BROWSER_MAP = {
    "chrome": "Chrome",
    "firefox": "Firefox",
    "safari": "Safari",
    "edge": "Edge",
    "opera": "Opera",
    "msie": "IE",
    "trident": "IE",
}

_OS_MAP = {
    "windows": "Windows",
    "macintosh": "macOS",
    "linux": "Linux",
    "android": "Android",
    "iphone": "iOS",
    "ipad": "iOS",
}


def parse_user_agent(user_agent: str) -> str:
    """Best-effort parse of a User-Agent string into a human-readable device string."""
    if not user_agent:
        return "Unknown Device"

    ua = user_agent.lower()

    # Browser
    browser = "Unknown Browser"
    for token, name in _BROWSER_MAP.items():
        if token in ua:
            browser = name
            # Try to extract version
            idx = ua.find(token)
            suffix = user_agent[idx + len(token):]
            if suffix.startswith("/"):
                ver = suffix.split()[0].split("/")[1]
                if ver:
                    browser = f"{name} {ver}"
            break

    # OS
    os_name = "Unknown OS"
    for token, name in _OS_MAP.items():
        if token in ua:
            os_name = name
            # Try to extract version for macOS / Windows
            if name == "macOS":
                idx = ua.find("macintosh")
                suffix = user_agent[idx:]
                parts = suffix.split(")")
                for p in parts:
                    if "mac os x" in p.lower() or "macos" in p.lower():
                        ver_part = p.split(":")[-1].strip().replace("_", ".")
                        if ver_part:
                            os_name = f"macOS {ver_part}"
                        break
            elif name == "Windows":
                if "windows nt 10" in ua:
                    os_name = "Windows 11"
                elif "windows nt 6.3" in ua:
                    os_name = "Windows 8.1"
                elif "windows nt 6.1" in ua:
                    os_name = "Windows 10"
            elif name == "iOS":
                idx = ua.find(token)
                suffix = user_agent[idx + len(token):]
                parts = suffix.split(")")
                for p in parts:
                    ver = p.strip().replace("_", ".").split()[-1]
                    if ver and ver[0].isdigit():
                        os_name = f"{name} {ver}"
                        break
            elif name == "Android":
                idx = ua.find("android")
                suffix = user_agent[idx + len("android"):]
                ver = suffix.split(";")[0].strip()
                if ver:
                    os_name = f"Android {ver}"
            break

    # Mobile detection
    mobile = "mobile" in ua or "android" in ua or "iphone" in ua
    device_type = "Mobile" if mobile else ""

    return f"{browser} on {os_name}" + (f" {device_type}" if device_type else "")


def _get_client_ip(request) -> str:
    """Extract client IP from request, respecting X-Forwarded-For."""
    if not request:
        return "unknown"
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    real_ip = request.headers.get("x-real-ip")
    if real_ip:
        return real_ip.strip()
    if request.client:
        return request.client.host
    return "unknown"


# ---------------------------------------------------------------------------
# Session CRUD
# ---------------------------------------------------------------------------

def record_login(
    db: DBSession,
    user: models.User,
    user_agent: str = "",
    request=None,
    remember_me: bool = False,
) -> models.UserSession:
    """Create a new UserSession record on login. Returns the created session."""
    device = parse_user_agent(user_agent)
    ip = _get_client_ip(request)

    session = models.UserSession(
        tenant_id=user.tenant_id,
        user_id=user.id,
        user_agent=user_agent[:500] if user_agent else None,
        device=device,
        ip_address=ip,
        location=None,
        is_current=True,
        is_revoked=False,
        created_at=datetime.utcnow(),
        last_active_at=datetime.utcnow(),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    logger.info("Recorded session for user %s from %s (%s)", user.email, ip, device)
    return session


def list_active_sessions(db: DBSession, user: models.User) -> List[dict]:
    """Return all non-revoked sessions for a user, newest first."""
    sessions = (
        db.query(models.UserSession)
        .filter(
            models.UserSession.user_id == user.id,
            models.UserSession.is_revoked == False,
        )
        .order_by(models.UserSession.last_active_at.desc())
        .all()
    )
    return [
        {
            "id": str(s.id),
            "user_id": s.user_id,
            "email": user.email,
            "device": s.device or "Unknown Device",
            "ip": s.ip_address or "unknown",
            "location": s.location or "Unknown Location",
            "activeSince": _relative_time(s.last_active_at),
            "isCurrent": s.is_current,
        }
        for s in sessions
    ]


def revoke_session(db: DBSession, user: models.User, session_id: str) -> bool:
    """Revoke a single session. Returns True if found and revoked."""
    try:
        sid = int(session_id)
    except (ValueError, TypeError):
        return False
    session = (
        db.query(models.UserSession)
        .filter(
            models.UserSession.id == sid,
            models.UserSession.user_id == user.id,
        )
        .first()
    )
    if not session or session.is_current:
        return False
    session.is_revoked = True
    db.commit()
    return True


def revoke_all_other_sessions(db: DBSession, user: models.User) -> int:
    """Revoke all sessions for a user except the current one. Returns count revoked."""
    count = (
        db.query(models.UserSession)
        .filter(
            models.UserSession.user_id == user.id,
            models.UserSession.is_current == False,
            models.UserSession.is_revoked == False,
        )
        .update({"is_revoked": True})
    )
    db.commit()
    return count


def touch_session(db: DBSession, session_id: int) -> None:
    """Update last_active_at for a session (called on each request)."""
    try:
        s = db.query(models.UserSession).filter(models.UserSession.id == session_id).first()
        if s:
            s.last_active_at = datetime.utcnow()
            db.commit()
    except Exception:
        pass


def _relative_time(dt: datetime) -> str:
    """Convert a datetime to a human-readable relative string like '2 hours ago'."""
    if not dt:
        return "unknown"
    now = datetime.utcnow()
    if dt.tzinfo is None:
        diff = now - dt
    else:
        diff = now.replace(tzinfo=None) - dt.replace(tzinfo=None)

    seconds = int(diff.total_seconds())
    if seconds < 60:
        return "just now"
    elif seconds < 3600:
        mins = seconds // 60
        return f"{mins} minute{'s' if mins != 1 else ''} ago"
    elif seconds < 86400:
        hours = seconds // 3600
        return f"{hours} hour{'s' if hours != 1 else ''} ago"
    else:
        days = seconds // 86400
        return f"{days} day{'s' if days != 1 else ''} ago"
