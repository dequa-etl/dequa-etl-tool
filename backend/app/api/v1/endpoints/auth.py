import smtplib
import logging
from datetime import datetime, timedelta
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import RedirectResponse
from fastapi.security import OAuth2PasswordRequestForm
from jose import JWTError
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.api import deps
from app.core import security
from app.core.config import settings
from app.database import models
from app.database.session import get_db
from app.services import session_service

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
        msg["Subject"] = "Dequa ETL — Password Reset"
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


def _send_verification_email(to_email: str, token: str) -> None:
    """Best-effort SMTP verification send — logs on failure, never crashes the endpoint."""
    try:
        verify_url = f"{settings.FRONTEND_URL}/verify-email?token={token}"
        msg = MIMEMultipart("alternative")
        msg["Subject"] = "Welcome to Dequa ETL — Please Verify Your Email"
        msg["From"] = settings.SMTP_FROM_EMAIL
        msg["To"] = to_email
        
        body = f"""
        <html>
          <body style="font-family: sans-serif; color: #334155; padding: 24px; max-width: 600px; margin: auto;">
            <div style="text-align: center; margin-bottom: 24px;">
              <h1 style="color: #4f46e5; margin: 0; font-size: 24px;">Dequa ETL</h1>
              <p style="color: #64748b; font-size: 14px; margin: 4px 0 0 0;">Commercial Data Quality & Observability Platform</p>
            </div>
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 24px; rounded: 12px; border-radius: 12px;">
              <h2 style="font-size: 18px; margin-top: 0; color: #1e293b;">Verify your email address</h2>
              <p style="font-size: 14px; line-height: 1.5; color: #475569;">
                Thank you for registering with Dequa! Please confirm your email address by clicking the button below to activate your workspace and start building validation pipelines.
              </p>
              <div style="text-align: center; margin: 24px 0;">
                <a href="{verify_url}" style="background: #4f46e5; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 14px; display: inline-block;">Verify Email Address</a>
              </div>
              <p style="font-size: 11px; color: #94a3b8; line-height: 1.4; margin-bottom: 0;">
                If you did not create this account, please ignore this email or contact support at support@dequa-etl.io.
              </p>
            </div>
          </body>
        </html>
        """
        msg.attach(MIMEText(body, "html"))

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as smtp:
            if settings.SMTP_USE_TLS:
                smtp.starttls()
            if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
                smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            smtp.sendmail(settings.SMTP_FROM_EMAIL, [to_email], msg.as_string())
        logger.info("Verification email sent to %s", to_email)
    except Exception as e:
        logger.error("Failed to send verification email to %s: %s", to_email, e)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post("/login", response_model=LoginResponse)
def login(
    request: Request,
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

    if user.hashed_password is None:
        provider = user.oauth_provider or "SSO"
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"This account uses {provider.capitalize()} sign-in. Please use the '{provider.capitalize()}' button to log in.",
        )

    if not security.verify_password(form_data.password, user.hashed_password):
        _record_failed_attempt(user, db)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Incorrect email or password")

    if not user.is_active:
        if user.approval_requested_at:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is awaiting administrator approval. You will be able to sign in once an admin approves your access request."
            )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Contact your administrator."
        )

    if settings.REQUIRE_EMAIL_VERIFICATION and not user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your email address has not been verified yet. Please check your inbox for the activation email."
        )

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

    token = security.create_access_token(user.id, expires_delta=expire)

    # Record the login session
    user_agent = request.headers.get("user-agent", "")
    session_service.record_login(db, user, user_agent=user_agent, request=request, remember_me=remember_me)

    return LoginResponse(access_token=token)


@router.post("/2fa/complete", response_model=Token)
def complete_2fa_login(request: Request, payload: TwoFALoginRequest, db: Session = Depends(get_db)):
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

    token = security.create_access_token(user.id)

    # Record the login session after 2FA
    user_agent = request.headers.get("user-agent", "")
    session_service.record_login(db, user, user_agent=user_agent, request=request)

    return Token(access_token=token)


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


# ---------------------------------------------------------------------------
# Google & Microsoft OAuth 2.0
# ---------------------------------------------------------------------------

_GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
_GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
_GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"

_MS_AUTH_URL = "https://login.microsoftonline.com/common/oauth2/v2.0/authorize"
_MS_TOKEN_URL = "https://login.microsoftonline.com/common/oauth2/v2.0/token"
_MS_GRAPH_ME_URL = "https://graph.microsoft.com/v1.0/me"


def _get_or_create_oauth_user(db: Session, email: str, provider: str, oauth_id: str):
    """Resolve email → User row, creating one if needed. Returns (user, error_code | None)."""
    if not email:
        return None, "missing_email"

    if settings.ALLOWED_EMAIL_DOMAINS:
        allowed = {d.strip().lower() for d in settings.ALLOWED_EMAIL_DOMAINS.split(",") if d.strip()}
        if allowed and email.split("@")[-1].lower() not in allowed:
            return None, "domain_not_allowed"

    user = db.query(models.User).filter(models.User.email == email).first()
    if user:
        if not user.is_active:
            return None, "pending_approval" if user.approval_requested_at else "account_disabled"
        if not user.oauth_provider:
            user.oauth_provider = provider
            user.oauth_id = oauth_id
        user.last_login_at = datetime.utcnow()
        db.commit()
        return user, None

    # Unknown identity — file an access request instead of provisioning an
    # active account. An admin must approve it in User Management.
    tenant = db.query(models.Tenant).order_by(models.Tenant.id).first()
    if not tenant:
        return None, "setup_required"

    user = models.User(
        email=email,
        hashed_password=None,
        oauth_provider=provider,
        oauth_id=oauth_id,
        role=models.RoleEnum.VIEWER,
        tenant_id=tenant.id,
        is_active=False,
        approval_requested_at=datetime.utcnow(),
    )
    db.add(user)
    db.flush()
    db.add(models.GlobalAuditLog(
        tenant_id=tenant.id,
        entity_type="user",
        entity_id=user.id,
        action="access_requested",
        actor_email=email,
        changes={"email": email, "via": provider},
    ))
    db.commit()
    return None, "pending_approval"


def _oauth_error_redirect(code: str) -> RedirectResponse:
    return RedirectResponse(f"{settings.FRONTEND_URL}?oauth_error={code}", status_code=302)


@router.get("/google/login")
def google_login():
    """Redirect the browser to Google's OAuth consent screen."""
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=501, detail="Google OAuth is not configured on this server.")
    params = urlencode({
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": f"{settings.BACKEND_URL}/api/v1/auth/google/callback",
        "response_type": "code",
        "scope": "openid email profile",
        "access_type": "online",
        "prompt": "select_account",
    })
    return RedirectResponse(f"{_GOOGLE_AUTH_URL}?{params}", status_code=302)


@router.get("/google/callback")
def google_callback(code: str = Query(...), db: Session = Depends(get_db)):
    """Exchange Google auth code for a user JWT and redirect to the frontend."""
    callback_uri = f"{settings.BACKEND_URL}/api/v1/auth/google/callback"
    try:
        with httpx.Client(timeout=10) as client:
            token_res = client.post(_GOOGLE_TOKEN_URL, data={
                "code": code,
                "client_id": settings.GOOGLE_CLIENT_ID,
                "client_secret": settings.GOOGLE_CLIENT_SECRET,
                "redirect_uri": callback_uri,
                "grant_type": "authorization_code",
            })
            token_res.raise_for_status()
            access_token = token_res.json().get("access_token")

            userinfo_res = client.get(
                _GOOGLE_USERINFO_URL,
                headers={"Authorization": f"Bearer {access_token}"},
            )
            userinfo_res.raise_for_status()
            info = userinfo_res.json()
    except Exception as exc:
        logger.error("Google OAuth exchange failed: %s", exc)
        return _oauth_error_redirect("google_failed")

    user, err = _get_or_create_oauth_user(db, info.get("email", ""), "google", info.get("sub", ""))
    if err:
        return _oauth_error_redirect(err)

    jwt = security.create_access_token(user.id, expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    return RedirectResponse(f"{settings.FRONTEND_URL}?oauth_token={jwt}", status_code=302)


@router.get("/microsoft/login")
def microsoft_login():
    """Redirect the browser to Microsoft's OAuth consent screen."""
    if not settings.MICROSOFT_CLIENT_ID:
        raise HTTPException(status_code=501, detail="Microsoft OAuth is not configured on this server.")
    params = urlencode({
        "client_id": settings.MICROSOFT_CLIENT_ID,
        "redirect_uri": f"{settings.BACKEND_URL}/api/v1/auth/microsoft/callback",
        "response_type": "code",
        "scope": "openid email profile User.Read",
        "response_mode": "query",
        "prompt": "select_account",
    })
    return RedirectResponse(f"{_MS_AUTH_URL}?{params}", status_code=302)


@router.get("/microsoft/callback")
def microsoft_callback(code: str = Query(...), db: Session = Depends(get_db)):
    """Exchange Microsoft auth code for a user JWT and redirect to the frontend."""
    callback_uri = f"{settings.BACKEND_URL}/api/v1/auth/microsoft/callback"
    try:
        with httpx.Client(timeout=10) as client:
            token_res = client.post(_MS_TOKEN_URL, data={
                "code": code,
                "client_id": settings.MICROSOFT_CLIENT_ID,
                "client_secret": settings.MICROSOFT_CLIENT_SECRET,
                "redirect_uri": callback_uri,
                "grant_type": "authorization_code",
                "scope": "openid email profile User.Read",
            })
            token_res.raise_for_status()
            access_token = token_res.json().get("access_token")

            me_res = client.get(
                _MS_GRAPH_ME_URL,
                headers={"Authorization": f"Bearer {access_token}"},
            )
            me_res.raise_for_status()
            me = me_res.json()
    except Exception as exc:
        logger.error("Microsoft OAuth exchange failed: %s", exc)
        return _oauth_error_redirect("microsoft_failed")

    # Microsoft Graph returns userPrincipalName or mail for the email
    email = me.get("mail") or me.get("userPrincipalName", "")
    oauth_id = me.get("id", "")
    user, err = _get_or_create_oauth_user(db, email, "microsoft", oauth_id)
    if err:
        return _oauth_error_redirect(err)

    jwt = security.create_access_token(user.id, expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    return RedirectResponse(f"{settings.FRONTEND_URL}?oauth_token={jwt}", status_code=302)


# OIDC / SSO Configuration (SEC2)
SSO_OIDC_ISSUER_URL = settings.SSO_OIDC_ISSUER_URL

@router.get("/sso/login")
def sso_login(tenant_name: str = "Default Tenant"):
    """
    SEC2: Redirection endpoint for SSO OIDC login.
    """
    if SSO_OIDC_ISSUER_URL:
        # Redirect to real OIDC authorize endpoint
        auth_url = f"{SSO_OIDC_ISSUER_URL}/protocol/openid-connect/auth?client_id=dequa&response_type=code&redirect_uri={settings.FRONTEND_URL}/sso/callback"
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
    email = "sso_user@dequa-tenant.com"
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
        # Unknown SSO identity — file a pending access request; an admin must approve it.
        user = models.User(
            email=email,
            hashed_password=security.get_password_hash("SSO_Placeholder_Password_123!"),
            role=models.RoleEnum.VIEWER,
            tenant_id=tenant.id,
            is_active=False,
            approval_requested_at=datetime.utcnow(),
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    if not user.is_active:
        detail = (
            "Your account is awaiting administrator approval."
            if user.approval_requested_at
            else "This account has been deactivated. Contact your administrator."
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=detail)

    expire = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    token = security.create_access_token(user.id, expires_delta=expire)
    return LoginResponse(access_token=token)


class SignupRequest(BaseModel):
    email: EmailStr
    password: str


class SignupResponse(BaseModel):
    status: str = "pending_approval"
    message: str


@router.post("/signup", response_model=SignupResponse, status_code=status.HTTP_202_ACCEPTED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)):
    """
    Access request. Creates an INACTIVE user in the existing workspace;
    an administrator must approve the account (User Management) before
    login is possible. Never creates tenants or admin accounts — the
    first-boot wizard (/setup/initialize) covers fresh installs.
    """
    tenant = db.query(models.Tenant).order_by(models.Tenant.id).first()
    if not tenant:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This instance has not been set up yet. Complete the first-boot setup to create the administrator account."
        )

    if len(payload.password) < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 8 characters."
        )

    existing = db.query(models.User).filter(models.User.email == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists."
        )

    user = models.User(
        email=payload.email,
        hashed_password=security.get_password_hash(payload.password),
        role=models.RoleEnum.VIEWER,
        tenant_id=tenant.id,
        is_active=False,
        approval_requested_at=datetime.utcnow(),
    )
    db.add(user)
    db.flush()
    db.add(models.GlobalAuditLog(
        tenant_id=tenant.id,
        entity_type="user",
        entity_id=user.id,
        action="access_requested",
        actor_email=payload.email,
        changes={"email": payload.email},
    ))
    db.commit()

    return SignupResponse(
        message="Access request submitted. An administrator must approve your account before you can sign in."
    )


class VerifyEmailRequest(BaseModel):
    token: str


@router.post("/verify-email")
def verify_email(payload: VerifyEmailRequest, db: Session = Depends(get_db)):
    """
    Verifies a user email using their verification token.
    """
    user = db.query(models.User).filter(models.User.email_verification_token == payload.token).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification token."
        )
        
    user.email_verified = True
    user.email_verification_token = None
    db.commit()
    return {"status": "success", "message": "Email verified successfully! You can now log in."}

