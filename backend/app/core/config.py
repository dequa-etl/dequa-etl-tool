import os
import sys
import secrets
from pydantic_settings import BaseSettings

# ---------------------------------------------------------------------------
# Known insecure default keys — the app will refuse to start in production
# if SECRET_KEY matches any of these.
# ---------------------------------------------------------------------------
_INSECURE_DEFAULT_KEYS = {
    "super-secret-key-for-jwt",
    "dev-secret-key-change-in-prod-abc123xyz",
    "changeme",
    "secret",
}


class Settings(BaseSettings):
    PROJECT_NAME: str = os.getenv("PROJECT_NAME", "ETL AI Agent SaaS")
    API_V1_STR: str = os.getenv("API_V1_STR", "/api/v1")

    # Environment: "development" | "staging" | "production"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")

    SECRET_KEY: str = os.getenv("SECRET_KEY", os.getenv("JWT_SECRET_KEY", "super-secret-key-for-jwt"))

    # When True, seed demo users (admin@dequa.com, etc.) on startup.
    # MUST be False in production.
    SEED_DEV_DATA: bool = os.getenv("SEED_DEV_DATA", "true").lower() in ("true", "1", "yes")

    # Comma-separated list of allowed CORS origins. If empty, defaults to localhost only.
    ALLOWED_ORIGINS: str = os.getenv("ALLOWED_ORIGINS", "")

    # Token lifetimes
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", str(60 * 24)))
    REMEMBER_ME_EXPIRE_DAYS: int = int(os.getenv("REMEMBER_ME_EXPIRE_DAYS", "30"))
    REFRESH_TOKEN_EXPIRE_DAYS: int = int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "30"))
    PASSWORD_RESET_EXPIRE_MINUTES: int = int(os.getenv("PASSWORD_RESET_EXPIRE_MINUTES", "30"))
    TWO_FA_PENDING_EXPIRE_MINUTES: int = int(os.getenv("TWO_FA_PENDING_EXPIRE_MINUTES", "5"))

    # Account lockout
    ACCOUNT_LOCKOUT_THRESHOLD: int = int(os.getenv("ACCOUNT_LOCKOUT_THRESHOLD", "5"))
    ACCOUNT_LOCKOUT_DURATION_MINUTES: int = int(os.getenv("ACCOUNT_LOCKOUT_DURATION_MINUTES", "30"))

    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./etl_saas.db")
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")

    # AI Engine Settings
    OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "ollama")
    OLLAMA_MODEL_NAME: str = os.getenv("OLLAMA_MODEL_NAME", "mistral")
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "NA")
    OPENAI_MODEL_NAME: str = os.getenv("OPENAI_MODEL_NAME", "gpt-4o")
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "NA")
    GEMINI_MODEL_NAME: str = os.getenv("GEMINI_MODEL_NAME", "gemini-2.5-flash")

    # SMTP Email Settings
    SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USERNAME: str = os.getenv("SMTP_USERNAME", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM_EMAIL: str = os.getenv("SMTP_FROM_EMAIL", "alerts@dequa-etl.io")
    SMTP_USE_TLS: bool = os.getenv("SMTP_USE_TLS", "true").lower() == "true"

    # Frontend base URL (used in password-reset emails and OAuth redirects)
    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:5173")
    # Backend public URL (used to build OAuth callback URIs)
    BACKEND_URL: str = os.getenv("BACKEND_URL", "http://localhost:8000")
    SSO_OIDC_ISSUER_URL: str = os.getenv("SSO_OIDC_ISSUER_URL", "")

    # Google OAuth 2.0
    GOOGLE_CLIENT_ID: str = os.getenv("GOOGLE_CLIENT_ID", "")
    GOOGLE_CLIENT_SECRET: str = os.getenv("GOOGLE_CLIENT_SECRET", "")

    # Microsoft OAuth 2.0
    MICROSOFT_CLIENT_ID: str = os.getenv("MICROSOFT_CLIENT_ID", "")
    MICROSOFT_CLIENT_SECRET: str = os.getenv("MICROSOFT_CLIENT_SECRET", "")

    # Comma-separated list of allowed email domains for SSO (empty = allow all)
    ALLOWED_EMAIL_DOMAINS: str = os.getenv("ALLOWED_EMAIL_DOMAINS", "")

    # License key signing secret — MUST match the secret used in generate_license.py
    LICENSE_SECRET: str = os.getenv("LICENSE_SECRET", "dequa-license-secret-change-in-production")

    # Contact email shown in the trial banner — set to your sales/support address
    LICENSE_CONTACT_EMAIL: str = os.getenv("LICENSE_CONTACT_EMAIL", "license@dequa-etl.io")

    # Deployment mode: "on-premise" or "saas"
    DEPLOYMENT_MODE: str = os.getenv("DEPLOYMENT_MODE", "on-premise")

    # Set to true in SaaS mode to strictly gate user onboarding
    REQUIRE_EMAIL_VERIFICATION: bool = os.getenv("REQUIRE_EMAIL_VERIFICATION", "false").lower() in ("true", "1", "yes")

    class Config:
        case_sensitive = True


settings = Settings()

# ---------------------------------------------------------------------------
# Production safety: refuse to start with insecure default keys.
# ---------------------------------------------------------------------------
if settings.ENVIRONMENT in ("production", "staging"):
    if settings.SECRET_KEY in _INSECURE_DEFAULT_KEYS:
        print(
            "\n" + "=" * 72 + "\n"
            "  FATAL: SECRET_KEY is set to a known insecure default value.\n"
            "  You MUST set a strong, unique SECRET_KEY in production.\n"
            "  Generate one with: python -c \"import secrets; print(secrets.token_urlsafe(64))\"\n"
            + "=" * 72 + "\n"
        )
        sys.exit(1)
    if settings.SEED_DEV_DATA:
        print(
            "\n⚠️  WARNING: SEED_DEV_DATA=true in production/staging. "
            "Demo accounts will be created. Set SEED_DEV_DATA=false.\n"
        )


def resolve_file_connection_path(raw_folder: str | None) -> str:
    """Resolve folder path for local file connections.

    If raw_folder is empty, 'test_files', or a relative subfolder (e.g. 'sales' or 'test_files/sales'),
    it resolves to the appropriate directory inside UPLOAD_BASE_DIR (defaulting to /app/test_files
    in Docker or <cwd>/test_files locally).
    """
    base = os.environ.get("UPLOAD_BASE_DIR", os.path.join(os.getcwd(), "test_files"))
    if not raw_folder or not str(raw_folder).strip() or str(raw_folder).strip() in ("test_files", ""):
        return os.path.abspath(base)

    clean = str(raw_folder).strip().replace("\\", "/")
    if os.path.isabs(clean):
        return os.path.abspath(clean)

    clean = clean.strip("/")
    if clean == "test_files":
        return os.path.abspath(base)
    if clean.startswith("test_files/"):
        clean = clean[len("test_files/"):].lstrip("/")
        return os.path.abspath(os.path.join(base, clean))

    return os.path.abspath(os.path.join(base, clean))
