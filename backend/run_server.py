import os
import sys

PG_HOST = os.environ.get("POSTGRES_HOST", "localhost")
PG_PORT = int(os.environ.get("POSTGRES_PORT", 5433))
PG_USER = os.environ.get("POSTGRES_USER", "postgres_user")
PG_PASSWORD = os.environ.get("POSTGRES_PASSWORD", "postgres_pass")
PG_DB = os.environ.get("POSTGRES_DB", "etl_saas_db")
SQLA_URL = f"postgresql+psycopg2://{PG_USER}:{PG_PASSWORD}@{PG_HOST}:{PG_PORT}/{PG_DB}"

os.environ["DATABASE_URL"] = SQLA_URL
os.environ["SECRET_KEY"] = "dev-secret-key-change-in-prod-abc123xyz"

backend_dir = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, backend_dir)

from app.core.config import settings
settings.DATABASE_URL = SQLA_URL
settings.SECRET_KEY = os.environ["SECRET_KEY"]

import uvicorn

if __name__ == "__main__":
    uvicorn.run("app.main:app", host="0.0.0.0", port=3000, reload=False)
