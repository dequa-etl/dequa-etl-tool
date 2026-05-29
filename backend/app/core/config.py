import os
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    PROJECT_NAME: str = "ETL AI Agent SaaS"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = os.getenv("SECRET_KEY", "super-secret-key-for-jwt")

    # Token lifetimes
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24          # 24 hours (standard session)
    REMEMBER_ME_EXPIRE_DAYS: int = 30                    # 30 days when "remember me" is checked
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30                  # Refresh token lifetime
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30              # Password reset link TTL
    TWO_FA_PENDING_EXPIRE_MINUTES: int = 5               # 2FA challenge window

    # Account lockout
    ACCOUNT_LOCKOUT_THRESHOLD: int = 5                   # Failed attempts before lockout
    ACCOUNT_LOCKOUT_DURATION_MINUTES: int = 30           # How long to stay locked

    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./etl_saas.db")
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")

    # Airflow
    AIRFLOW_BASE_URL: str = os.getenv("AIRFLOW_BASE_URL", "http://airflow-webserver:8080")

    # AI Engine Settings
    OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "ollama")
    OLLAMA_MODEL_NAME: str = os.getenv("OLLAMA_MODEL_NAME", "mistral")
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "NA")
    OPENAI_MODEL_NAME: str = os.getenv("OPENAI_MODEL_NAME", "gpt-4o")
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "NA")
    GEMINI_MODEL_NAME: str = os.getenv("GEMINI_MODEL_NAME", "gemini-1.5-flash")

    # SMTP Email Settings
    SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USERNAME: str = os.getenv("SMTP_USERNAME", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM_EMAIL: str = os.getenv("SMTP_FROM_EMAIL", "alerts@aegis-etl.io")
    SMTP_USE_TLS: bool = os.getenv("SMTP_USE_TLS", "true").lower() == "true"

    # Frontend base URL (used in password-reset emails)
    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:5173")

    class Config:
        case_sensitive = True


settings = Settings()
