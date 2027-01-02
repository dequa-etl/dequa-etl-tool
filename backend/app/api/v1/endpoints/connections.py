import logging
from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import create_engine
from sqlalchemy.pool import QueuePool
from typing import List
import time
from collections import defaultdict
import threading

logger = logging.getLogger(__name__)

from app.database.session import get_db
from app.database import models
from app.schemas import core as schemas
from app.core.error_handling import public_error_detail
from app.api import deps
from app.core.config import resolve_file_connection_path

# ---------------------------------------------------------------------------
# Per-process SQLAlchemy engine cache — avoids creating a new engine (and
# therefore a new TCP connection) on every scratchpad query request.
# Keyed by the connection URL string so each unique DB gets its own pool.
# ---------------------------------------------------------------------------
_engine_cache: dict = {}
_engine_cache_lock = threading.Lock()


def _get_or_create_engine(url: str):
    """Return a cached SQLAlchemy engine for *url*, creating one if needed.

    Uses a QueuePool (pool_size=3, max_overflow=2) so connections are reused
    across requests.  pool_recycle=1800 prevents stale connections after the
    DB server closes idle sockets.
    """
    with _engine_cache_lock:
        if url not in _engine_cache:
            _engine_cache[url] = create_engine(
                url,
                poolclass=QueuePool,
                pool_size=3,
                max_overflow=2,
                pool_pre_ping=True,   # checks connection liveness before use
                pool_recycle=1800,    # recycle connections every 30 min
                connect_args={"connect_timeout": 10} if url.startswith("postgresql") else {},
            )
        return _engine_cache[url]

router = APIRouter()

# ---------------------------------------------------------------------------
# Introspection rate limiter (kept local — 30 req/min per IP for schema calls)
# ---------------------------------------------------------------------------
_rate_limit_store: dict = defaultdict(list)
_rate_limit_lock = threading.Lock()


def rate_limit_introspection(request: Request):
    client_ip = request.client.host if request.client else "unknown"
    now = time.time()
    window, max_requests = 60.0, 30

    with _rate_limit_lock:
        _rate_limit_store[client_ip] = [t for t in _rate_limit_store[client_ip] if now - t < window]
        if len(_rate_limit_store[client_ip]) >= max_requests:
            raise HTTPException(
                status_code=429,
                detail="Too many metadata introspection requests. Rate limit is 30 requests per minute.",
            )
        _rate_limit_store[client_ip].append(now)


# ---------------------------------------------------------------------------
# Query-execution rate limiter — stricter than introspection since every
# request opens a live DB engine/connection and runs SQL against it.
# ---------------------------------------------------------------------------
_query_rate_limit_store: dict = defaultdict(list)
_query_rate_limit_lock = threading.Lock()


def rate_limit_query_execution(request: Request):
    client_ip = request.client.host if request.client else "unknown"
    now = time.time()
    window, max_requests = 60.0, 10

    with _query_rate_limit_lock:
        _query_rate_limit_store[client_ip] = [t for t in _query_rate_limit_store[client_ip] if now - t < window]
        if len(_query_rate_limit_store[client_ip]) >= max_requests:
            raise HTTPException(
                status_code=429,
                detail="Too many query executions. Rate limit is 10 requests per minute.",
            )
        _query_rate_limit_store[client_ip].append(now)


def _require_connection_environment_access(
    db: Session, current_user: models.User, conn: "models.DataConnection", write: bool = False
) -> None:
    """Enforce the caller's per-environment role against the connection's own
    environment, mirroring the checks already applied on update/delete/clone."""
    role = deps.get_environment_role(db, current_user, conn.environment_id)
    role_val = role.value if hasattr(role, "value") else str(role)
    if write:
        if role_val not in ("engineer", "admin"):
            raise HTTPException(status_code=403, detail="You do not have write access to this environment.")
    elif role_val == "none":
        raise HTTPException(status_code=403, detail="You do not have access to this environment.")


# ---------------------------------------------------------------------------
# Connection CRUD
# ---------------------------------------------------------------------------

@router.post("/", response_model=schemas.DataConnectionResponse)
def create_connection(
    conn: schemas.DataConnectionCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
    environment_id: int = Depends(deps.get_current_environment_id),
    _: None = Depends(deps.require_environment_write_access),
):
    deps.require_tenant_access(conn.tenant_id, current_user)
    deps.enforce_connection_quota(db, conn.tenant_id)
    db_conn = models.DataConnection(**conn.model_dump(), environment_id=environment_id)
    db.add(db_conn)
    db.commit()
    db.refresh(db_conn)
    return db_conn


@router.post("/import", response_model=List[schemas.DataConnectionResponse])
def import_connections(
    conns: List[schemas.DataConnectionCreate],
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
    environment_id: int = Depends(deps.get_current_environment_id),
    _: None = Depends(deps.require_environment_write_access),
):
    created = []
    try:
        for conn in conns:
            deps.require_tenant_access(conn.tenant_id, current_user)
            db_conn = models.DataConnection(**conn.model_dump(), environment_id=environment_id)
            db.add(db_conn)
            created.append(db_conn)
        db.commit()
        for c in created:
            db.refresh(c)
        return created
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Bulk import failed: {str(e)}")


@router.get("/tenant/{tenant_id}", response_model=schemas.PaginatedResponse[schemas.DataConnectionResponse])
def get_tenant_connections(
    tenant_id: int,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    environment_id: int = Depends(deps.get_current_environment_id),
    _: None = Depends(deps.require_environment_view_access),
):
    deps.require_tenant_access(tenant_id, current_user)
    base = db.query(models.DataConnection).filter(
        models.DataConnection.tenant_id == tenant_id,
        models.DataConnection.is_deleted == False,
        models.DataConnection.environment_id == environment_id,
    )
    return {"total": base.count(), "items": base.offset(skip).limit(limit).all()}


@router.get("/trash/tenant/{tenant_id}", response_model=schemas.PaginatedResponse[schemas.DataConnectionResponse])
def get_trash_connections(
    tenant_id: int,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    deps.require_tenant_access(tenant_id, current_user)
    base = db.query(models.DataConnection).filter(
        models.DataConnection.tenant_id == tenant_id,
        models.DataConnection.is_deleted == True,
    )
    return {"total": base.count(), "items": base.offset(skip).limit(limit).all()}


@router.put("/{connection_id}", response_model=schemas.DataConnectionResponse)
def update_connection(
    connection_id: int,
    conn_update: schemas.DataConnectionUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    db_conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not db_conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(db_conn.tenant_id, current_user)

    # Scoped environment check
    env_role = deps.get_environment_role(db, current_user, db_conn.environment_id)
    env_role_val = env_role.value if hasattr(env_role, 'value') else str(env_role)
    if env_role_val not in ("engineer", "admin"):
        raise HTTPException(status_code=403, detail="You do not have write access to this environment.")

    update_data = conn_update.model_dump(exclude_unset=True)
    if "connection_details" in update_data and db_conn.connection_details:
        merged = dict(db_conn.connection_details)
        merged.update(update_data.pop("connection_details"))
        db_conn.connection_details = merged

    for key, value in update_data.items():
        setattr(db_conn, key, value)

    db.commit()
    db.refresh(db_conn)
    return db_conn


@router.delete("/{connection_id}")
def delete_connection(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)

    # Scoped environment check
    env_role = deps.get_environment_role(db, current_user, conn.environment_id)
    env_role_val = env_role.value if hasattr(env_role, 'value') else str(env_role)
    if env_role_val not in ("engineer", "admin"):
        raise HTTPException(status_code=403, detail="You do not have write access to this environment.")

    referenced = db.query(models.Pipeline).filter(
        models.Pipeline.is_deleted == False,
        (models.Pipeline.source_conn_id == connection_id) |
        (models.Pipeline.target_conn_id == connection_id),
    ).first()
    if referenced:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot delete connection: referenced by active pipeline '{referenced.name}'",
        )

    db.add(models.GlobalAuditLog(
        tenant_id=conn.tenant_id,
        entity_type="connection",
        entity_id=conn.id,
        action="delete",
        actor_email=current_user.email,
        changes={"name": conn.name, "db_type": conn.db_type},
    ))
    conn.is_deleted = True
    db.commit()
    return {"detail": "Connection soft-deleted successfully"}


@router.post("/{connection_id}/clone", response_model=schemas.DataConnectionResponse)
def clone_connection(
    connection_id: int,
    target_env_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    orig = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not orig:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(orig.tenant_id, current_user)

    tgt_role = deps.get_environment_role(db, current_user, target_env_id)
    tgt_role_val = tgt_role.value if hasattr(tgt_role, 'value') else str(tgt_role)
    if tgt_role_val not in ("engineer", "admin"):
        raise HTTPException(status_code=403, detail="You do not have write access to the target environment.")

    src_role = deps.get_environment_role(db, current_user, orig.environment_id)
    src_role_val = src_role.value if hasattr(src_role, 'value') else str(src_role)
    if src_role_val == "none":
        raise HTTPException(status_code=403, detail="You do not have access to the source environment.")

    tgt_env = db.query(models.Environment).filter(
        models.Environment.id == target_env_id,
        models.Environment.tenant_id == orig.tenant_id,
    ).first()
    if not tgt_env:
        raise HTTPException(status_code=404, detail="Target environment not found")

    cloned = models.DataConnection(
        tenant_id=orig.tenant_id,
        name=f"{orig.name} (Shared)",
        db_type=orig.db_type,
        connection_details=orig.connection_details,
        environment_id=target_env_id,
    )
    db.add(cloned)
    db.commit()
    db.refresh(cloned)

    orig_schema_cfg = db.query(models.ConnectionSchemaObservabilityConfig).filter(
        models.ConnectionSchemaObservabilityConfig.connection_id == orig.id
    ).first()
    if orig_schema_cfg:
        cloned_schema_cfg = models.ConnectionSchemaObservabilityConfig(
            tenant_id=orig.tenant_id,
            connection_id=cloned.id,
            enabled=orig_schema_cfg.enabled,
            schedule_cron=orig_schema_cfg.schedule_cron,
            schedule_enabled=orig_schema_cfg.schedule_enabled,
        )
        db.add(cloned_schema_cfg)

    orig_table_cfgs = db.query(models.TableObservabilityConfig).filter(
        models.TableObservabilityConfig.connection_id == orig.id
    ).all()
    for otc in orig_table_cfgs:
        cloned_otc = models.TableObservabilityConfig(
            tenant_id=orig.tenant_id,
            connection_id=cloned.id,
            table_name=otc.table_name,
            enabled=otc.enabled,
            max_drop_percent=otc.max_drop_percent,
            max_increase_percent=otc.max_increase_percent,
            schedule_cron=otc.schedule_cron,
            schedule_enabled=otc.schedule_enabled,
        )
        db.add(cloned_otc)

    db.commit()
    db.refresh(cloned)
    return cloned


@router.post("/{connection_id}/restore", response_model=schemas.DataConnectionResponse)
def restore_connection(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)
    conn.is_deleted = False
    db.commit()
    db.refresh(conn)
    return conn


@router.delete("/{connection_id}/hard")
def hard_delete_connection(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)

    referenced = db.query(models.Pipeline).filter(
        models.Pipeline.is_deleted == False,
        (models.Pipeline.source_conn_id == connection_id) |
        (models.Pipeline.target_conn_id == connection_id),
    ).first()
    if referenced:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot permanently delete connection: referenced by active pipeline '{referenced.name}'",
        )

    db.add(models.GlobalAuditLog(
        tenant_id=conn.tenant_id,
        entity_type="connection",
        entity_id=conn.id,
        action="hard_delete",
        actor_email=current_user.email,
        changes={"name": conn.name, "db_type": conn.db_type},
    ))
    db.delete(conn)
    db.commit()
    return {"detail": "Connection permanently deleted"}


# ---------------------------------------------------------------------------
# Connection testing
# ---------------------------------------------------------------------------

@router.post("/test/{connection_id}")
def test_saved_connection(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)
    _require_connection_environment_access(db, current_user, conn)

    from app.services.connection_tester import test_database_connection
    result = test_database_connection(conn.db_type, conn.connection_details)
    if result.get("status") == "error":
        result = dict(result)
        result["message"] = public_error_detail(log_message="Saved connection test failed")

    # Save the test outcome to database
    from datetime import datetime
    details = dict(conn.connection_details) if conn.connection_details else {}
    details["last_test"] = {
        "status": result["status"],
        "message": result["message"],
        "at": datetime.utcnow().isoformat() + "Z"
    }
    conn.connection_details = details
    db.add(conn)
    db.commit()
    return result




_SFTP_EXTS = ('.csv', '.json', '.xlsx', '.xls')

# ---------------------------------------------------------------------------
# SFTP file cache — avoids re-downloading unchanged remote files on every query
# Cache key: {uid}_{mtime}_{filename}  where uid = md5(conn_id:remote_path/fname)
# ---------------------------------------------------------------------------
import os as _os, hashlib as _hashlib, tempfile as _tempfile
_SFTP_CACHE_DIR = _os.path.join(_tempfile.gettempdir(), "dequa_sftp_cache")
_os.makedirs(_SFTP_CACHE_DIR, exist_ok=True)


def _sftp_cache_path(conn_id, remote_path: str, fname: str, mtime: int) -> str:
    uid = _hashlib.md5(f"{conn_id}:{remote_path}/{fname}".encode()).hexdigest()[:14]
    return _os.path.join(_SFTP_CACHE_DIR, f"{uid}_{mtime}_{fname}")


def _sftp_evict_stale(conn_id, remote_path: str, fname: str, current_mtime: int):
    """Remove cached copies of fname whose mtime no longer matches."""
    uid = _hashlib.md5(f"{conn_id}:{remote_path}/{fname}".encode()).hexdigest()[:14]
    prefix = f"{uid}_"
    keep = f"{uid}_{current_mtime}_{fname}"
    for entry in _os.listdir(_SFTP_CACHE_DIR):
        if entry.startswith(prefix) and entry != keep:
            try:
                _os.remove(_os.path.join(_SFTP_CACHE_DIR, entry))
            except OSError:
                pass


def _sql_referenced_files(sql: str, candidates: list) -> list:
    """
    Return only candidates whose filename appears in the SQL text.
    Falls back to all candidates when none match (bare SELECT * still works).
    """
    sql_lower = sql.lower()
    matched = [f for f in candidates if f.lower() in sql_lower]
    return matched if matched else candidates


def _sftp_connect(conn_details: dict):
    """Return an open (SSHClient, SFTPClient) pair from connection_details."""
    import io, os, paramiko
    from app.core.ssh import create_verified_ssh_client
    in_docker = os.path.exists("/.dockerenv") or os.environ.get("RUNNING_IN_DOCKER", "").lower() in ("1", "true", "yes")
    host = conn_details.get("host", "")
    if in_docker and host in ("localhost", "127.0.0.1", "::1"):
        host = "host.docker.internal"
    pkey = None
    if conn_details.get("ssh_pkey"):
        pkey = paramiko.RSAKey.from_private_key(io.StringIO(conn_details["ssh_pkey"]))
    client = create_verified_ssh_client()
    client.connect(
        hostname=host,
        port=int(conn_details.get("port", 22)),
        username=conn_details.get("username", ""),
        password=conn_details.get("password") or None,
        pkey=pkey,
        timeout=15,
    )
    return client, client.open_sftp()


def _list_sftp_files(conn_details: dict) -> list:
    """Return filenames (csv/json/xlsx/xls) at the configured remote path."""
    client, sftp = _sftp_connect(conn_details)
    try:
        remote_path = conn_details.get("database") or "."
        entries = sftp.listdir(remote_path)
        return [e for e in entries if e.lower().endswith(_SFTP_EXTS)]
    finally:
        sftp.close()
        client.close()


def _run_sftp_query(conn_details: dict, sql: str, conn_id=None):
    """
    Download SFTP files into DuckDB in-memory and execute SQL.

    Optimisations vs. the naive version:
    - Only downloads files actually referenced in the SQL (skips irrelevant files).
    - Caches each file locally keyed by its remote mtime; re-downloads only when
      the file has changed.  Repeated queries on unchanged data are near-instant.
    """
    try:
        import duckdb
    except ImportError:
        raise HTTPException(status_code=500, detail="DuckDB is not installed.")

    import io, pandas as pd, tempfile
    from datetime import datetime

    client, sftp = _sftp_connect(conn_details)
    remote_path = (conn_details.get("database") or ".").rstrip("/") or "."
    cache_key = conn_id or _hashlib.md5(str(conn_details).encode()).hexdigest()[:10]
    db = duckdb.connect(":memory:")

    try:
        all_files = [f for f in sftp.listdir(remote_path) if f.lower().endswith(_SFTP_EXTS)]
        files_to_load = _sql_referenced_files(sql, all_files)

        for fname in files_to_load:
            try:
                stat = sftp.stat(f"{remote_path}/{fname}")
                mtime = int(stat.st_mtime) if stat and stat.st_mtime else 0
                cache_path = _sftp_cache_path(cache_key, remote_path, fname, mtime)

                if _os.path.exists(cache_path):
                    df = pd.read_pickle(cache_path)
                else:
                    buf = io.BytesIO()
                    sftp.getfo(f"{remote_path}/{fname}", buf)
                    buf.seek(0)
                    if fname.lower().endswith(".csv"):
                        df = pd.read_csv(buf)
                    elif fname.lower().endswith(".json"):
                        df = pd.read_json(buf)
                    else:
                        df = pd.read_excel(buf)

                    # Atomic write then evict stale copies
                    with tempfile.NamedTemporaryFile(
                        dir=_SFTP_CACHE_DIR, delete=False, suffix=".tmp"
                    ) as tf:
                        df.to_pickle(tf.name)
                    _os.replace(tf.name, cache_path)
                    _sftp_evict_stale(cache_key, remote_path, fname, mtime)

                db.register(fname, df)
            except Exception as e:
                print(f"[SFTPQuery] Could not load {fname}: {e}")
    finally:
        sftp.close()
        client.close()

    result = db.execute(sql)
    columns = [d[0] for d in result.description] if result.description else []
    rows = [
        {col: (str(val) if isinstance(val, (datetime, bytes)) else val)
         for col, val in zip(columns, row)}
        for row in result.fetchmany(200)
    ]
    return columns, rows


def _run_file_query(conn_details: dict, sql: str):
    """Execute SQL against CSV/JSON/Excel files using DuckDB in-memory."""
    try:
        import duckdb
    except ImportError:
        raise HTTPException(status_code=500, detail="DuckDB is not installed. Add 'duckdb' to requirements.txt and rebuild.")

    import pandas as pd
    import os
    from datetime import datetime

    raw_folder = conn_details.get('folder_path') or conn_details.get('database') or 'test_files'
    folder_path = resolve_file_connection_path(raw_folder)
    db = duckdb.connect(':memory:')

    registered_files = []
    if os.path.exists(folder_path):
        for fname in os.listdir(folder_path):
            fpath = os.path.join(folder_path, fname)
            try:
                if fname.lower().endswith('.csv'):
                    df = pd.read_csv(fpath, low_memory=False)
                elif fname.lower().endswith('.json'):
                    df = pd.read_json(fpath)
                elif fname.lower().endswith(('.xlsx', '.xls')):
                    df = pd.read_excel(fpath)
                else:
                    continue
                df.columns = [str(c).strip() for c in df.columns]
                db.register(fname, df)
                registered_files.append(fname)
            except Exception as e:
                print(f"[FileQuery] Could not load {fname}: {e}")

    # Auto-quote registered filenames with spaces or dots in sql if they appear unquoted,
    # and strip any schema prefixes like "public.file.csv" or public."file.csv".
    # Sort longest names first to prevent substring collision (e.g. 'Amazon Sale Report.csv' vs 'Sale Report.csv')
    import re
    for fname in sorted(registered_files, key=len, reverse=True):
        esc = re.escape(fname)
        pattern = rf'"[a-zA-Z0-9_]+\.{esc}"|([a-zA-Z0-9_]+\.)?"{esc}"|(?<!["\'`\w]){esc}(?!["\'`\w])'
        sql = re.sub(pattern, f'"{fname}"', sql)

    result = db.execute(sql)
    columns = [d[0] for d in result.description] if result.description else []
    rows = [
        {col: (str(val) if isinstance(val, (datetime, bytes)) else val)
         for col, val in zip(columns, row)}
        for row in result.fetchmany(200)
    ]
    return columns, rows


def _run_cloud_storage_query(db_type: str, conn_details: dict, sql: str):
    """Execute SQL against S3 / Azure Blob / GCS files using DuckDB in-memory.

    Downloads up to 5 matching files into BytesIO, registers each as a DuckDB
    view named after its filename, then runs the caller's SQL.
    """
    try:
        import duckdb
    except ImportError:
        raise HTTPException(status_code=500, detail="DuckDB is not installed. Add 'duckdb' to requirements.txt.")

    import pandas as pd
    from io import BytesIO
    from datetime import datetime as _dt

    _CLOUD_EXTS = (".csv", ".json", ".jsonl", ".ndjson", ".parquet")

    def _load_to_duckdb(db, fname: str, buf: BytesIO):
        buf.seek(0)
        ext = fname.rsplit(".", 1)[-1].lower() if "." in fname else ""
        if ext == "csv":
            df = pd.read_csv(buf)
        elif ext in ("json", "jsonl", "ndjson"):
            df = pd.read_json(buf, lines=ext in ("jsonl", "ndjson"))
        elif ext == "parquet":
            import pyarrow.parquet as pq
            df = pq.read_table(buf).to_pandas()
        else:
            return False
        db.register(fname, df)
        registered_cloud_files.append(fname)
        return True

    duck = duckdb.connect(":memory:")
    registered_cloud_files = []

    if db_type == "s3":
        try:
            import boto3
        except ImportError:
            raise HTTPException(status_code=500, detail="boto3 not installed. Add 'boto3>=1.34.0' to requirements.txt.")
        bucket = conn_details.get("bucket") or conn_details.get("database", "")
        region = conn_details.get("region", "us-east-1")
        access_key = conn_details.get("access_key", "")
        secret_key = conn_details.get("secret_key", "")
        prefix = (conn_details.get("remote_path") or conn_details.get("folder_path") or "").lstrip("/")
        s3_client = boto3.client(
            "s3", region_name=region,
            aws_access_key_id=access_key or None,
            aws_secret_access_key=secret_key or None,
        )
        paginator = s3_client.get_paginator("list_objects_v2")
        loaded = 0
        for page in paginator.paginate(Bucket=bucket, Prefix=prefix):
            for obj in page.get("Contents", []):
                key = obj["Key"]
                fname = key.split("/")[-1] if "/" in key else key
                if not fname or not any(fname.lower().endswith(e) for e in _CLOUD_EXTS):
                    continue
                try:
                    buf = BytesIO()
                    s3_client.download_fileobj(bucket, key, buf)
                    if _load_to_duckdb(duck, fname, buf):
                        loaded += 1
                except Exception as _e:
                    print(f"[S3Query] Could not load {key}: {_e}")
                if loaded >= 5:
                    break
            if loaded >= 5:
                break

    elif db_type == "azure_blob":
        try:
            from azure.storage.blob import BlobServiceClient
        except ImportError:
            raise HTTPException(status_code=500, detail="azure-storage-blob not installed. Add 'azure-storage-blob>=12.19.0' to requirements.txt.")
        conn_str = conn_details.get("connection_string", "")
        account = conn_details.get("storage_account", "")
        account_key = conn_details.get("account_key", "")
        container = conn_details.get("container") or conn_details.get("database", "")
        prefix = (conn_details.get("remote_path") or "").lstrip("/")
        if conn_str:
            svc = BlobServiceClient.from_connection_string(conn_str)
        elif account and account_key:
            svc = BlobServiceClient(
                account_url=f"https://{account}.blob.core.windows.net",
                credential=account_key,
            )
        else:
            raise HTTPException(status_code=400, detail="Azure Blob: provide connection_string or storage_account + account_key.")
        cc = svc.get_container_client(container)
        loaded = 0
        for blob in cc.list_blobs(name_starts_with=prefix):
            fname = blob.name.split("/")[-1] if "/" in blob.name else blob.name
            if not fname or not any(fname.lower().endswith(e) for e in _CLOUD_EXTS):
                continue
            try:
                buf = BytesIO(cc.download_blob(blob.name).readall())
                if _load_to_duckdb(duck, fname, buf):
                    loaded += 1
            except Exception as _e:
                print(f"[AzureBlobQuery] Could not load {blob.name}: {_e}")
            if loaded >= 5:
                break

    elif db_type == "gcs":
        try:
            from google.cloud import storage as _gcs
            from google.oauth2 import service_account as _sa
        except ImportError:
            raise HTTPException(status_code=500, detail="google-cloud-storage not installed. Add 'google-cloud-storage>=2.16.0' to requirements.txt.")
        import json as _json
        bucket_name = conn_details.get("bucket") or conn_details.get("database", "")
        project_id = conn_details.get("project_id", "")
        sa_json = conn_details.get("service_account_json", "")
        prefix = (conn_details.get("remote_path") or "").lstrip("/")
        if sa_json:
            sa_info = _json.loads(sa_json) if isinstance(sa_json, str) else sa_json
            creds = _sa.Credentials.from_service_account_info(sa_info)
            gcs_client = _gcs.Client(project=project_id, credentials=creds)
        else:
            gcs_client = _gcs.Client(project=project_id)
        loaded = 0
        for blob in gcs_client.list_blobs(bucket_name, prefix=prefix):
            fname = blob.name.split("/")[-1] if "/" in blob.name else blob.name
            if not fname or not any(fname.lower().endswith(e) for e in _CLOUD_EXTS):
                continue
            try:
                buf = BytesIO()
                blob.download_to_file(buf)
                if _load_to_duckdb(duck, fname, buf):
                    loaded += 1
            except Exception as _e:
                print(f"[GCSQuery] Could not load {blob.name}: {_e}")
            if loaded >= 5:
                break

    import re
    for fname in sorted(registered_cloud_files, key=len, reverse=True):
        pattern = rf'(?<!["\'`\w]){re.escape(fname)}(?!["\'`\w])'
        sql = re.sub(pattern, f'"{fname}"', sql)

    result = duck.execute(sql)
    columns = [d[0] for d in result.description] if result.description else []
    rows = [
        {col: (str(val) if isinstance(val, (_dt, bytes)) else val)
         for col, val in zip(columns, row)}
        for row in result.fetchmany(200)
    ]
    return columns, rows


def _append_limit_if_missing(sql: str) -> str:
    import re
    # Strip trailing semicolons and whitespace for regex matching
    clean_sql = sql.strip().rstrip(';').strip()

    # Check if the query ends with LIMIT followed by digits
    if not re.search(r'\blimit\s+\d+\s*(?:;\s*)?$', clean_sql, re.IGNORECASE):
        clean_sql += " LIMIT 200"

    if sql.strip().endswith(';'):
        clean_sql += ";"
    return clean_sql


@router.post("/test/{connection_id}/query")
def run_connection_test_query(
    connection_id: int,
    req: schemas.QueryRunnerRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
    _rl=Depends(rate_limit_query_execution),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)
    _require_connection_environment_access(db, current_user, conn)

    sql = req.query.strip()
    if not sql:
        raise HTTPException(status_code=400, detail="Query cannot be empty.")

    # This is a read-only test/exploration console (see #25) — never allow
    # DML/DDL to run against a live customer database through it.
    from app.services.db_helper import assert_read_only_sql
    assert_read_only_sql(sql)
    tokens = [t for t in sql.lower().split() if t]
    if not tokens or tokens[0] not in ("select", "with"):
        raise HTTPException(
            status_code=400,
            detail="Only read-only SELECT or WITH queries are permitted for safety.",
        )

    # Automatically add LIMIT 200 if the query doesn't specify one to prevent database load
    sql = _append_limit_if_missing(sql)

    from datetime import datetime

    start = time.time()

    # File and cloud-storage connections are queried with DuckDB — no SQLAlchemy needed
    if conn.db_type.lower() in ('s3', 'azure_blob', 'gcs'):
        try:
            columns, rows = _run_cloud_storage_query(conn.db_type.lower(), conn.connection_details, sql)
            return {
                "status": "success",
                "columns": columns,
                "rows": rows,
                "execution_time_ms": int((time.time() - start) * 1000),
                "rows_affected": None,
            }
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Cloud storage query failed: {str(e)}")

    if conn.db_type.lower() == 'sftp':
        try:
            columns, rows = _run_sftp_query(conn.connection_details, sql, conn_id=conn.id)
            return {
                "status": "success",
                "columns": columns,
                "rows": rows,
                "execution_time_ms": int((time.time() - start) * 1000),
                "rows_affected": None,
            }
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"SFTP query failed: {str(e)}")

    if conn.db_type.lower() == 'file':
        try:
            columns, rows = _run_file_query(conn.connection_details, sql)
            return {
                "status": "success",
                "columns": columns,
                "rows": rows,
                "execution_time_ms": int((time.time() - start) * 1000),
                "rows_affected": None,
            }
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"File query failed: {str(e)}")

    from app.services.schema_extractor import ssh_tunnel_context, get_sqlalchemy_url

    try:
        with ssh_tunnel_context(conn.db_type, conn.connection_details) as local_port:
            url = get_sqlalchemy_url(conn.db_type, conn.connection_details, local_port)
            if not url:
                raise HTTPException(status_code=400, detail=f"Unsupported db type: {conn.db_type}")

            # Use the cached engine — avoids a fresh TCP+auth handshake per query.
            # SSH-tunnelled connections use a different local port each time so
            # they cannot be pooled safely; fall back to a disposable engine.
            if local_port:
                from sqlalchemy import text
                disposable = create_engine(url, pool_pre_ping=True)
                try:
                    with disposable.connect() as connection:
                        start = time.time()  # measure SQL-only time
                        result = connection.execute(text(sql))
                        columns = list(result.keys())
                        rows = []
                        for row in result:
                            if len(rows) >= 200:
                                break
                            from datetime import datetime
                            rows.append({
                                col: str(val) if isinstance(val, (datetime, bytes)) else val
                                for col, val in zip(columns, row)
                            })
                finally:
                    disposable.dispose()
            else:
                engine = _get_or_create_engine(url)
                from sqlalchemy import text
                with engine.connect() as connection:
                    start = time.time()  # measure SQL-only time
                    result = connection.execute(text(sql))
                    columns = list(result.keys())
                    rows = []
                    for row in result:
                        if len(rows) >= 200:
                            break
                        from datetime import datetime
                        rows.append({
                            col: str(val) if isinstance(val, (datetime, bytes)) else val
                            for col, val in zip(columns, row)
                        })

            return {
                "status": "success",
                "columns": columns,
                "rows": rows,
                "execution_time_ms": int((time.time() - start) * 1000),
                "rows_affected": None,
            }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Query failed: {str(e)}")


# ---------------------------------------------------------------------------
# Schema / table introspection (rate-limited)
# ---------------------------------------------------------------------------

@router.get("/{connection_id}/schemas")
def get_connection_schemas(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    _rl=Depends(rate_limit_introspection),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)
    _require_connection_environment_access(db, current_user, conn)
    from app.services.schema_extractor import fetch_schemas
    try:
        return fetch_schemas(conn.db_type, conn.connection_details)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/{connection_id}/tables")
def get_connection_tables(
    connection_id: int,
    schema: str = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    _rl=Depends(rate_limit_introspection),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)
    _require_connection_environment_access(db, current_user, conn)
    from app.services.schema_extractor import fetch_tables
    try:
        return fetch_tables(conn.db_type, conn.connection_details, schema=schema)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/{connection_id}/tables/{table_name}/columns")
def get_table_columns(
    connection_id: int,
    table_name: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    _rl=Depends(rate_limit_introspection),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)
    _require_connection_environment_access(db, current_user, conn)
    from app.services.schema_extractor import fetch_columns
    try:
        return fetch_columns(conn.db_type, conn.connection_details, table_name)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/{connection_id}/tables/{table_name}/columns-with-types")
def get_table_columns_with_types(
    connection_id: int,
    table_name: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    _rl=Depends(rate_limit_introspection),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)
    _require_connection_environment_access(db, current_user, conn)
    from app.services.schema_extractor import fetch_columns_with_types
    try:
        return fetch_columns_with_types(conn.db_type, conn.connection_details, table_name)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/{connection_id}/tables/{table_name}/columns-metadata")
def get_table_columns_metadata(
    connection_id: int,
    table_name: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    _rl=Depends(rate_limit_introspection),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)
    _require_connection_environment_access(db, current_user, conn)
    from app.services.schema_extractor import fetch_columns_metadata
    try:
        return fetch_columns_metadata(conn.db_type, conn.connection_details, table_name)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


# ---------------------------------------------------------------------------
# #105 — Column profiling
# ---------------------------------------------------------------------------

@router.get("/{connection_id}/tables/{table_name}/columns/{column_name}/profile")
def get_column_profile(
    connection_id: int,
    table_name: str,
    column_name: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    _rl=Depends(rate_limit_introspection),
):
    """Return min/max/avg/null%/distinct for a single column via a live SQL profile query."""
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)
    _require_connection_environment_access(db, current_user, conn)

    from app.services.schema_extractor import ssh_tunnel_context, get_sqlalchemy_url
    from sqlalchemy import create_engine, text as sa_text, inspect

    try:
        with ssh_tunnel_context(conn.db_type, conn.connection_details) as local_port:
            url = get_sqlalchemy_url(conn.db_type, conn.connection_details, local_port)
            if not url:
                raise HTTPException(status_code=400, detail=f"Unsupported db_type: {conn.db_type}")

            eng = create_engine(url)
            insp = inspect(eng)
            from app.services.validation_engine import _q, _qt

            # SQLAlchemy's inspector takes schema as a separate kwarg -- it does NOT
            # split a dotted "schema.table" string on its own, so a qualified name
            # here would otherwise raise NoSuchTableError on the literal dotted
            # string. Quoting each part separately below keeps the raw SQL correct too
            # (a single quoted "schema.table" identifier is not valid SQL).
            if "." in table_name:
                schema_name, table_name_only = table_name.split(".", 1)
            else:
                schema_name, table_name_only = None, table_name
            quoted_table = _qt(table_name, conn.db_type)

            col_meta = next(
                (c for c in insp.get_columns(table_name_only, schema=schema_name) if c["name"].lower() == column_name.lower()),
                None,
            )
            if col_meta is None:
                raise HTTPException(status_code=404, detail="Column not found")
            quoted_column = _q(str(col_meta["name"]), conn.db_type)
            data_type = str(col_meta["type"]) if col_meta else "UNKNOWN"
            is_numeric = any(t in data_type.upper() for t in ("INT", "FLOAT", "DECIMAL", "NUMERIC", "DOUBLE", "REAL", "MONEY"))

            profile_sql = f"""
                SELECT
                    COUNT(1) AS row_count,
                    COUNT({quoted_column}) AS non_null_count,
                    COUNT(DISTINCT {quoted_column}) AS distinct_count
                    {f', MIN({quoted_column}) AS min_value, MAX({quoted_column}) AS max_value, AVG(CAST({quoted_column} AS FLOAT)) AS avg_value' if is_numeric else ''}
                FROM {quoted_table}
            """

            with eng.connect() as connection:
                row = connection.execute(sa_text(profile_sql.strip())).fetchone()

            row_count = int(row[0]) if row else 0
            non_null_count = int(row[1]) if row else 0
            distinct_count = int(row[2]) if row else 0
            null_count = row_count - non_null_count
            null_pct = round(null_count / row_count * 100, 1) if row_count else 0.0

            result = {
                "column": column_name,
                "table": table_name,
                "data_type": data_type,
                "row_count": row_count,
                "null_count": null_count,
                "null_pct": null_pct,
                "distinct_count": distinct_count,
                "min_value": str(row[3]) if is_numeric and row else None,
                "max_value": str(row[4]) if is_numeric and row else None,
                "avg_value": str(round(float(row[5]), 4)) if is_numeric and row and row[5] is not None else None,
                "top_values": None,
            }

            if not is_numeric:
                top_sql = f'SELECT {quoted_column} AS value, COUNT(1) AS cnt FROM {quoted_table} GROUP BY {quoted_column} ORDER BY cnt DESC LIMIT 10'
                with eng.connect() as connection:
                    top_rows = connection.execute(sa_text(top_sql)).fetchall()
                result["top_values"] = [{"value": str(r[0]), "count": int(r[1])} for r in top_rows]

            return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Column profile failed: {str(e)}")


# ---------------------------------------------------------------------------
# #108 — dbt model discovery
# ---------------------------------------------------------------------------

@router.get("/{connection_id}/dbt-models")
def get_dbt_models(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    _rl=Depends(rate_limit_introspection),
):
    """List tables/views from a dbt-linked connection, grouped by schema (layer)."""
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)
    _require_connection_environment_access(db, current_user, conn)

    from app.services.schema_extractor import ssh_tunnel_context, get_sqlalchemy_url
    from sqlalchemy import create_engine, inspect

    try:
        with ssh_tunnel_context(conn.db_type, conn.connection_details) as local_port:
            url = get_sqlalchemy_url(conn.db_type, conn.connection_details, local_port)
            if not url:
                raise HTTPException(status_code=400, detail=f"Unsupported db_type: {conn.db_type}")

            eng = create_engine(url)
            insp = inspect(eng)
            schemas = insp.get_schema_names()

            models_list = []
            dbt_schemas = [s for s in schemas if s not in ("information_schema", "pg_catalog", "sys")]
            for schema in dbt_schemas[:8]:
                try:
                    tables = insp.get_table_names(schema=schema)
                    views = insp.get_view_names(schema=schema)
                    for name in (tables + views):
                        try:
                            cols = insp.get_columns(name, schema=schema)
                            models_list.append({
                                "name": name,
                                "schema": schema,
                                "description": f"{'View' if name in views else 'Table'} in {schema} schema",
                                "tags": [schema],
                                "row_estimate": None,
                                "columns": [c["name"] for c in cols],
                            })
                        except Exception:
                            continue
                except Exception:
                    continue

            return models_list

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"dbt model discovery failed: {str(e)}")


# ---------------------------------------------------------------------------
# File connection upload support
# ---------------------------------------------------------------------------

@router.post("/{connection_id}/upload")
def upload_file_to_connection(
    connection_id: int,
    file: UploadFile = File(...),
    overwrite: bool = False,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    import os
    import shutil
    from fastapi import UploadFile, File

    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)

    if conn.db_type.lower() != "file":
        raise HTTPException(
            status_code=400,
            detail="Only Local File Storage connections accept file uploads."
        )

    raw_folder = conn.connection_details.get("folder_path") or conn.connection_details.get("database") or "test_files"
    folder_path = resolve_file_connection_path(raw_folder)
    try:
        from app.core.security_guard import validate_safe_filename
        filename = validate_safe_filename(file.filename or "")
    except (ValueError, PermissionError) as val_err:
        raise HTTPException(status_code=400, detail=str(val_err))

    try:
        os.makedirs(folder_path, mode=0o777, exist_ok=True)
        try:
            os.chmod(folder_path, 0o777)
        except Exception as exc:
            logger.warning("Connection operation skipped: %s", exc)
        dest = os.path.join(folder_path, filename)

        # Avoid redundant downloads/writes by checking if file already exists
        if os.path.exists(dest) and not overwrite:
            return {"status": "skipped", "message": f"File '{filename}' already exists on the server. Skipping upload.", "filename": filename}

        with open(dest, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        return {"status": "success", "message": f"Successfully uploaded '{filename}' to folder '{folder_path}'", "filename": filename}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {str(e)}")


@router.get("/{connection_id}/files", response_model=List[str])
def list_connection_files(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    import os
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)

    db_type = conn.db_type.lower()

    if db_type == "sftp":
        try:
            return _list_sftp_files(conn.connection_details)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"SFTP file listing failed: {str(e)}")

    if db_type != "file":
        raise HTTPException(
            status_code=400,
            detail="Only Local File Storage and SFTP connections support listing files."
        )

    raw_folder = conn.connection_details.get("folder_path") or conn.connection_details.get("database") or "test_files"
    folder_path = resolve_file_connection_path(raw_folder)
    if not os.path.exists(folder_path):
        return []
    try:
        return [f for f in os.listdir(folder_path) if f.endswith(('.csv', '.json', '.xlsx', '.xls'))]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to list files: {str(e)}")


@router.delete("/{connection_id}/files/{filename}")
def delete_connection_file(
    connection_id: int,
    filename: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
):
    import os
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)

    if conn.db_type.lower() != "file":
        raise HTTPException(
            status_code=400,
            detail="Only Local File Storage connections support file deletion."
        )

    raw_folder = conn.connection_details.get("folder_path") or conn.connection_details.get("database") or "test_files"
    folder_path = resolve_file_connection_path(raw_folder)
    from app.core.config import resolve_file_within_root
    try:
        filepath = resolve_file_within_root(folder_path, filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail=f"File '{filename}' not found on server.")

    try:
        os.remove(filepath)
        return {"status": "success", "message": f"Successfully deleted '{filename}'"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete file: {str(e)}")

# ---------------------------------------------------------------------------
# Table Observability
# ---------------------------------------------------------------------------

@router.get("/{connection_id}/tables/{table_name}/observability", response_model=dict)
def get_table_observability(
    connection_id: int,
    table_name: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)

    config = db.query(models.TableObservabilityConfig).filter(
        models.TableObservabilityConfig.connection_id == connection_id,
        models.TableObservabilityConfig.table_name == table_name
    ).first()

    logs = db.query(models.TableRowCountLog).filter(
        models.TableRowCountLog.connection_id == connection_id,
        models.TableRowCountLog.table_name == table_name
    ).order_by(models.TableRowCountLog.measured_at.desc()).limit(10).all()

    return {
        "config": schemas.TableObservabilityConfigResponse.model_validate(config) if config else None,
        "logs": [schemas.TableRowCountLogResponse.model_validate(log) for log in logs]
    }

@router.post("/{connection_id}/tables/{table_name}/observability", response_model=schemas.TableObservabilityConfigResponse)
def configure_table_observability(
    connection_id: int,
    table_name: str,
    config_in: schemas.TableObservabilityConfigUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)

    config = db.query(models.TableObservabilityConfig).filter(
        models.TableObservabilityConfig.connection_id == connection_id,
        models.TableObservabilityConfig.table_name == table_name
    ).first()

    if not config:
        config = models.TableObservabilityConfig(
            tenant_id=conn.tenant_id,
            connection_id=connection_id,
            table_name=table_name,
            **config_in.model_dump(exclude_unset=True)
        )
        db.add(config)
    else:
        for key, value in config_in.model_dump(exclude_unset=True).items():
            setattr(config, key, value)

    db.commit()
    db.refresh(config)
    return config

@router.post("/{connection_id}/tables/{table_name}/observability/run")
def run_table_observability_check(
    connection_id: int,
    table_name: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(conn.tenant_id, current_user)

    config = db.query(models.TableObservabilityConfig).filter(
        models.TableObservabilityConfig.connection_id == connection_id,
        models.TableObservabilityConfig.table_name == table_name
    ).first()

    if not config or not config.enabled:
        raise HTTPException(status_code=400, detail="Observability is not enabled for this table")

    from app.services.observability import run_observability_check_for_table
    try:
        run_observability_check_for_table(db, config)
        return {"status": "success", "message": "Observability check completed"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

