import base64
import hashlib
import os
import secrets
from datetime import datetime, timedelta
from typing import Any, Union, Optional

from jose import jwt
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

import bcrypt

from app.core.config import settings

# ---------------------------------------------------------------------------
# Credential encryption (AES-256-GCM) — used by EncryptedJSON TypeDecorator
# ---------------------------------------------------------------------------

def encrypt_credential(plain_text: str) -> str:
    if not plain_text:
        return ""
    if plain_text.startswith("enc::"):
        return plain_text
    key = hashlib.sha256(settings.SECRET_KEY.encode()).digest()
    aesgcm = AESGCM(key)
    nonce = os.urandom(12)  # 96-bit nonce
    ciphertext = aesgcm.encrypt(nonce, plain_text.encode(), None)
    return "enc::" + base64.b64encode(nonce + ciphertext).decode("utf-8")


def decrypt_credential(encrypted_text: str) -> str:
    if not encrypted_text or not encrypted_text.startswith("enc::"):
        return encrypted_text
    try:
        raw = base64.b64decode(encrypted_text[len("enc::"):])
        if len(raw) < 12:
            return encrypted_text
        key = hashlib.sha256(settings.SECRET_KEY.encode()).digest()
        aesgcm = AESGCM(key)
        return aesgcm.decrypt(raw[:12], raw[12:], None).decode("utf-8")
    except Exception as e:
        print(f"Decryption failed: {e}")
        return encrypted_text


# ---------------------------------------------------------------------------
# Password hashing (bcrypt)
# ---------------------------------------------------------------------------

ALGORITHM = "HS256"

_BCRYPT_MAX_BYTES = 72


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain.encode("utf-8")[:_BCRYPT_MAX_BYTES],
            hashed.encode("utf-8"),
        )
    except ValueError:
        return False


def get_password_hash(password: str) -> str:
    return bcrypt.hashpw(
        password.encode("utf-8")[:_BCRYPT_MAX_BYTES],
        bcrypt.gensalt(rounds=12),
    ).decode("utf-8")


# ---------------------------------------------------------------------------
# JWT tokens
# ---------------------------------------------------------------------------

def create_access_token(subject: Union[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    expire = datetime.utcnow() + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    return jwt.encode({"exp": expire, "sub": str(subject), "type": "access"}, settings.SECRET_KEY, algorithm=ALGORITHM)


def create_2fa_pending_token(user_id: int) -> str:
    """Short-lived token issued after password check when 2FA is required."""
    expire = datetime.utcnow() + timedelta(minutes=settings.TWO_FA_PENDING_EXPIRE_MINUTES)
    return jwt.encode({"exp": expire, "sub": str(user_id), "type": "2fa_pending"}, settings.SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    """Decode any JWT; raises jose.JWTError on failure."""
    return jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])


# ---------------------------------------------------------------------------
# Password reset tokens
# ---------------------------------------------------------------------------

def generate_password_reset_token() -> str:
    """Generate a cryptographically random URL-safe token."""
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    """Store the sha256 digest of a one-time token — never the raw value."""
    # codeql[py/weak-sensitive-data-hashing]: The token is a 32-byte URL-safe
    # cryptographic random value, so SHA-256 is used only as a fast digest.
    return hashlib.sha256(token.encode()).hexdigest()


# ---------------------------------------------------------------------------
# TOTP two-factor authentication (pyotp)
# ---------------------------------------------------------------------------

def generate_totp_secret() -> str:
    """Return a new random base-32 TOTP secret."""
    try:
        import pyotp
        return pyotp.random_base32()
    except ImportError:
        raise RuntimeError("pyotp is required for 2FA. Run: pip install pyotp")


def get_totp_uri(secret: str, email: str) -> str:
    """Return an otpauth:// URI suitable for QR code generation."""
    try:
        import pyotp
        return pyotp.TOTP(secret).provisioning_uri(name=email, issuer_name="Dequa ETL")
    except ImportError:
        raise RuntimeError("pyotp is required for 2FA.")


def verify_totp(secret: str, code: str) -> bool:
    """Validate a 6-digit TOTP code with ±1 window tolerance."""
    try:
        import pyotp
        return pyotp.TOTP(secret).verify(code, valid_window=1)
    except ImportError:
        raise RuntimeError("pyotp is required for 2FA.")


# ---------------------------------------------------------------------------
# API keys
# ---------------------------------------------------------------------------

_API_KEY_PREFIX_LEN = 8


def generate_api_key() -> tuple[str, str, str]:
    """
    Return (raw_key, prefix, key_hash).
    raw_key is shown to the user once and never stored.
    Only prefix and key_hash are persisted.
    """
    raw = "dequa_" + secrets.token_urlsafe(32)
    prefix = raw[:_API_KEY_PREFIX_LEN + 6]  # "dequa_" + 8 chars
    key_hash = hashlib.sha256(raw.encode()).hexdigest()
    return raw, prefix, key_hash


def verify_api_key(raw_key: str, stored_hash: str) -> bool:
    return hashlib.sha256(raw_key.encode()).hexdigest() == stored_hash
