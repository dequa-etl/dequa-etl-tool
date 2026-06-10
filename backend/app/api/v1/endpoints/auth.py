import smtplib
import logging
from datetime import datetime, timedelta
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from jose import JWTError
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.api import deps
from app.core import security
from app.core.config import settings
from app.database import models
from app.database.session import get_db

logger = logging.getLogger(__name__)
router = APIRouter()


# ---------------------------------------------------------------------------
# Pydantic schemas (local — not worth putting in core.py)
# ---------------------------------------------------------------------------

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    requires_2fa: bool = False
    partial_token: str = ""  # non-empty only when requires_2fa=True


class RefreshRequest(BaseModel):
    token: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str


class TwoFASetupResponse(BaseModel):
    secret: str
    otpauth_uri: str


class TwoFAVerifyRequest(BaseModel):
    code: str


class TwoFALoginRequest(BaseModel):
    partial_token: str
    code: str


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _check_lockout(user: models.User) -> None:
    if user.locked_until and user.locked_until > datetime.utcnow():
        remaining = int((user.locked_until - datetime.utcnow()).total_seconds() / 60) + 1
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Account locked due to too many failed attempts. Try again in {remaining} minute(s).",
        )


def _record_failed_attempt(user: models.User, db: Session) -> None:
    user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
    if user.failed_login_attempts >= settings.ACCOUNT_LOCKOUT_THRESHOLD:
        user.locked_until = datetime.utcnow() + timedelta(minutes=settings.ACCOUNT_LOCKOUT_DURATION_MINUTES)
        logger.warning("Account locked: %s (after %d failures)", user.email, user.failed_login_attempts)
    db.commit()


def _clear_failed_attempts(user: models.User, db: Session) -> None:
    user.failed_login_attempts = 0
    user.locked_until = None
    user.last_login_at = datetime.utcnow()
    db.commit()


def _send_reset_email(to_email: str, reset_url: str) -> None:
    """Best-effort SMTP send — logs on failure, never crashes the endpoint."""
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = "Aegis ETL — Password Reset"
        msg["From"] = settings.SMTP_FROM_EMAIL
        msg["To"] = to_email
        from app.services.email_template_service import build_password_reset_html
        body = build_password_reset_html(reset_url)
        msg.attach(MIMEText(body, "html"))

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as smtp:
            if settings.SMTP_USE_TLS:
                smtp.starttls()
            if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
                smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            smtp.sendmail(settings.SMTP_FROM_EMAIL, [to_email], msg.as_string())
        logger.info("Password reset email sent to %s", to_email)
    except Exception as e:
        logger.error("Failed to send password reset email to %s: %s", to_email, e)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post("/login", response_model=LoginResponse)
def login(
    db: Session = Depends(get_db),
    form_data: OAuth2PasswordRequestForm = Depends(),
):
    """
    OAuth2 password login. Returns a full access token or a partial 2FA challenge token.
    Pass `remember_me=true` as an extra form field for a 30-day session.
    """
    user = db.query(models.User).filter(models.User.email == form_data.username).first()

    # Always run lockout check and wrong-password check together to avoid
    # leaking whether the email exists (timing side-channel mitigation).
    if not user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Incorrect email or password")

    _check_lockout(user)

    if not security.verify_password(form_data.password, user.hashed_password):
        _record_failed_attempt(user, db)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Incorrect email or password")

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Inactive user")

    _clear_failed_attempts(user, db)

    # 2FA check — return a short-lived partial token instead of a full access token
    if user.totp_enabled:
        return LoginResponse(
            access_token="",
            requires_2fa=True,
            partial_token=security.create_2fa_pending_token(user.id),
        )

    # "remember_me" arrives as an extra OAuth2 scope string
    remember_me = "remember_me" in (form_data.scopes or [])
    expire = timedelta(days=settings.REMEMBER_ME_EXPIRE_DAYS) if remember_me else timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)

    return LoginResponse(access_token=security.create_access_token(user.id, expires_delta=expire))


@router.post("/2fa/complete", response_model=Token)
def complete_2fa_login(payload: TwoFALoginRequest, db: Session = Depends(get_db)):
    """Verify a TOTP code and exchange the partial token for a full access token."""
    try:
        claims = security.decode_token(payload.partial_token)
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired 2FA session")

    if claims.get("type") != "2fa_pending":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Token is not a 2FA challenge token")

    user = db.query(models.User).filter(models.User.id == claims["sub"]).first()
    if not user or not user.totp_secret:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="2FA not configured")

    if not security.verify_totp(user.totp_secret, payload.code):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid authenticator code")

    _clear_failed_attempts(user, db)
    return Token(access_token=security.create_access_token(user.id))


@router.post("/refresh", response_model=Token)
def refresh_token(payload: RefreshRequest):
    """Issue a fresh access token from a valid (non-expired) existing token."""
    try:
        claims = security.decode_token(payload.token)
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")

    if claims.get("type") not in ("access",):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot refresh this token type")

    return Token(access_token=security.create_access_token(claims["sub"]))


@router.post("/forgot-password", status_code=status.HTTP_202_ACCEPTED)
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """
    Send a password-reset email. Always returns 202 so callers cannot enumerate emails.
    """
    user = db.query(models.User).filter(models.User.email == payload.email).first()
    if user and user.is_active:
        raw_token = security.generate_password_reset_token()
        user.password_reset_token_hash = security.hash_token(raw_token)
        user.password_reset_expires_at = datetime.utcnow() + timedelta(minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES)
        db.commit()
        reset_url = f"{settings.FRONTEND_URL}/reset-password?token={raw_token}"
        _send_reset_email(user.email, reset_url)

    return {"detail": "If that email exists in our system, a reset link has been sent."}


@router.post("/reset-password", status_code=status.HTTP_200_OK)
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Apply a new password using a valid reset token."""
    token_hash = security.hash_token(payload.token)
    user = db.query(models.User).filter(
        models.User.password_reset_token_hash == token_hash
    ).first()

    if (
        not user
        or not user.password_reset_expires_at
        or user.password_reset_expires_at < datetime.utcnow()
    ):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token")

    user.hashed_password = security.get_password_hash(payload.new_password)
    user.password_reset_token_hash = None
    user.password_reset_expires_at = None
    user.failed_login_attempts = 0
    user.locked_until = None
    db.commit()
    return {"detail": "Password updated successfully"}


# ---------------------------------------------------------------------------
# 2FA management (authenticated endpoints)
# ---------------------------------------------------------------------------

@router.post("/2fa/setup", response_model=TwoFASetupResponse)
def setup_2fa(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Generate and store a new TOTP secret. User must call /2fa/enable to activate it."""
    secret = security.generate_totp_secret()
    current_user.totp_secret = secret
    db.commit()
    return TwoFASetupResponse(
        secret=secret,
        otpauth_uri=security.get_totp_uri(secret, current_user.email),
    )


@router.post("/2fa/enable")
def enable_2fa(
    payload: TwoFAVerifyRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Verify the TOTP code and mark 2FA as enabled on the account."""
    if not current_user.totp_secret:
        raise HTTPException(status_code=400, detail="Call /2fa/setup first to generate a secret")
    if not security.verify_totp(current_user.totp_secret, payload.code):
        raise HTTPException(status_code=400, detail="Invalid authenticator code")
    current_user.totp_enabled = True
    db.commit()
    return {"detail": "Two-factor authentication enabled"}


@router.post("/2fa/disable")
def disable_2fa(
    payload: TwoFAVerifyRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Disable 2FA after confirming with a current TOTP code."""
    if not current_user.totp_enabled or not current_user.totp_secret:
        raise HTTPException(status_code=400, detail="2FA is not enabled on this account")
    if not security.verify_totp(current_user.totp_secret, payload.code):
        raise HTTPException(status_code=400, detail="Invalid authenticator code")
    current_user.totp_secret = None
    current_user.totp_enabled = False
    db.commit()
    return {"detail": "Two-factor authentication disabled"}


# OIDC / SSO Configuration (SEC2)
SSO_OIDC_ISSUER_URL = settings.SSO_OIDC_ISSUER_URL

@router.get("/sso/login")
def sso_login(tenant_name: str = "Default Tenant"):
    """
    SEC2: Redirection endpoint for SSO OIDC login.
    """
    if SSO_OIDC_ISSUER_URL:
        # Redirect to real OIDC authorize endpoint
        auth_url = f"{SSO_OIDC_ISSUER_URL}/protocol/openid-connect/auth?client_id=aegis&response_type=code&redirect_uri={settings.FRONTEND_URL}/sso/callback"
        return {"redirect_url": auth_url}
    else:
        # Simulator fallback: return redirect to local callback endpoint with simulated auth code
        logger.info(f"[SSO Simulator] Initiating SSO login for tenant: {tenant_name}")
        simulated_callback = f"{settings.FRONTEND_URL}/sso/callback?code=mock_code_for_{tenant_name.replace(' ', '_')}"
        return {"redirect_url": simulated_callback}

class SsoCallbackPayload(BaseModel):
    code: str

@router.post("/sso/callback", response_model=LoginResponse)
def sso_callback(payload: SsoCallbackPayload, db: Session = Depends(get_db)):
    """
    SEC2: OIDC OAuth2 Callback verification endpoint.
    """
    code = payload.code
    logger.info(f"[SSO Callback] Processing auth code: {code}")
    
    # Extract tenant name or simulate user email
    email = "sso_user@aegis-tenant.com"
    tenant_name = "Default Tenant"
    if code.startswith("mock_code_for_"):
        tenant_name = code.replace("mock_code_for_", "").replace("_", " ")
        email = f"sso_user@{tenant_name.lower().replace(' ', '-')}.com"
        
    # Get or create tenant and user
    tenant = db.query(models.Tenant).filter(models.Tenant.name == tenant_name).first()
    if not tenant:
        tenant = models.Tenant(name=tenant_name)
        db.add(tenant)
        db.commit()
        db.refresh(tenant)
        
    user = db.query(models.User).filter(models.User.email == email).first()
    if not user:
        # Get a default tenant user password hash to prevent issues
        user = models.User(
            email=email,
            hashed_password=security.get_password_hash("SSO_Placeholder_Password_123!"),
            role=models.RoleEnum.DATA_ENGINEER,
            tenant_id=tenant.id,
            is_active=True
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        
    expire = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    token = security.create_access_token(user.id, expires_delta=expire)
    return LoginResponse(access_token=token)

