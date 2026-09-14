import logging
from sqlalchemy import create_engine, inspect, text
import time
import os
import json
import redis
from typing import Dict, Tuple, Any
from contextlib import contextmanager
from app.core.config import settings, resolve_file_connection_path

logger = logging.getLogger(__name__)

# Global Redis client configuration
_redis_client = None
_redis_disabled = False

def _get_redis_client():
    global _redis_client, _redis_disabled
    if _redis_disabled:
        return None
    if _redis_client is None:
        try:
            _redis_client = redis.Redis.from_url(settings.REDIS_URL, socket_timeout=2.0, socket_connect_timeout=2.0)
            _redis_client.ping()
        except Exception as e:
            print(f"[Redis Cache] Failed to connect to Redis at {settings.REDIS_URL}: {e}. Falling back to in-memory cache.")
            _redis_client = None
            _redis_disabled = True
    return _redis_client

try:
    from sshtunnel import SSHTunnelForwarder
    HAS_SSH = True
except ImportError:
    HAS_SSH = False

# Simple thread-safe, in-memory TTL cache: key -> (value, expiry_time)
_introspection_cache: Dict[Any, Tuple[Any, float]] = {}
CACHE_TTL = 300.0  # 5 minutes in seconds

def _get_cache_key(prefix: str, db_type: str, details: dict, *args) -> tuple:
    """
    Constructs a deterministic cache key based on connection details and query context.
    """
    host = details.get('host', '')
    port = details.get('port', '')
    database = details.get('database', '')
    username = details.get('username', '')
    service_name = details.get('service_name', '')
    return (prefix, db_type, host, port, database, username, service_name) + args

def _get_redis_key(prefix: str, db_type: str, details: dict, *args) -> str:
    """
    Constructs a deterministic Redis key string.
    """
    host = details.get('host', '')
    port = details.get('port', '')
    database = details.get('database', '')
    username = details.get('username', '')
    service_name = details.get('service_name', '')
    args_str = ":".join(str(a) for a in args)
    return f"dequa:cache:{prefix}:{db_type}:{host}:{port}:{database}:{username}:{service_name}:{args_str}"

def get_cached_item(prefix: str, db_type: str, details: dict, *args) -> Any:
    # Try Redis cache first
    r = _get_redis_client()
    if r is not None:
        try:
            r_key = _get_redis_key(prefix, db_type, details, *args)
            cached_val = r.get(r_key)
            if cached_val is not None:
                return json.loads(cached_val.decode('utf-8'))
        except Exception as e:
            print(f"[Redis Cache] Error getting key: {e}. Falling back to in-memory.")

    # Fallback to local in-memory cache
    key = _get_cache_key(prefix, db_type, details, *args)
    if key in _introspection_cache:
        val, expiry = _introspection_cache[key]
        if time.time() < expiry:
            return val
        else:
            del _introspection_cache[key]
    return None

def set_cached_item(prefix: str, db_type: str, details: dict, value: Any, *args):
    # Try Redis cache first
    r = _get_redis_client()
    if r is not None:
        try:
            r_key = _get_redis_key(prefix, db_type, details, *args)
            r.setex(r_key, int(CACHE_TTL), json.dumps(value))
            return
        except Exception as e:
            print(f"[Redis Cache] Error setting key: {e}. Falling back to in-memory.")

    # Fallback to local in-memory cache
    key = _get_cache_key(prefix, db_type, details, *args)
    _introspection_cache[key] = (value, time.time() + CACHE_TTL)

@contextmanager
def ssh_tunnel_context(db_type: str, details: dict):
    """
    Context manager that starts an SSH tunnel if enabled, yielding the local forwarded port
    or None if no tunnel is needed/active.
    """
    if not details.get('ssh_enabled'):
        yield None
        return

    if not HAS_SSH:
        print("SSH tunnel requested but 'sshtunnel' library is not installed. Connecting directly.")
        yield None
        return

    tunnel = None
    try:
        ssh_host = details.get('ssh_host')
        ssh_port = int(details.get('ssh_port', 22))
        ssh_user = details.get('ssh_username')
        ssh_password = details.get('ssh_password')
        ssh_pkey = details.get('ssh_pkey')

        # Resolve remote database host and port
        remote_host = details.get('host', '127.0.0.1')
        default_port = 5432
        db_type_lower = db_type.lower()
        if db_type_lower == "mysql":
            default_port = 3306
        elif db_type_lower == "mssql" or db_type_lower == "azure_synapse":
            default_port = 1433
        elif db_type_lower == "oracle":
            default_port = 1521
        elif db_type_lower == "sftp":
            default_port = 22

        remote_port = int(details.get('port', default_port))

        print(f"Establishing SSH Tunnel to {ssh_host}:{ssh_port} forwarding {remote_host}:{remote_port}...")
        
        kwargs = {}
        if ssh_password:
            kwargs['ssh_password'] = ssh_password
        if ssh_pkey:
            if os.path.exists(ssh_pkey):
                kwargs['ssh_pkey_or_hostkey'] = ssh_pkey
            else:
                from io import StringIO
                import paramiko
                try:
                    key = paramiko.RSAKey.from_private_key(StringIO(ssh_pkey))
                    kwargs['ssh_pkey_or_hostkey'] = key
                except Exception:
                    kwargs['ssh_pkey_or_hostkey'] = ssh_pkey

        tunnel = SSHTunnelForwarder(
            (ssh_host, ssh_port),
            ssh_username=ssh_user,
            remote_bind_address=(remote_host, remote_port),
            **kwargs
        )
        tunnel.start()
        print(f"SSH Tunnel successfully started on local port {tunnel.local_bind_port}")
        yield tunnel.local_bind_port
    except Exception as e:
        print(f"Failed to establish SSH Tunnel: {e}. Connecting directly as fallback.")
        yield None
    finally:
        if tunnel:
            tunnel.stop()
            print("SSH Tunnel stopped.")

def _resolve_host(host: str) -> str:
    """Rewrite localhost/127.0.0.1 to host.docker.internal when running inside Docker
    so connections reach the Windows/Mac host machine rather than the container itself."""
    import os
    in_docker = os.path.exists("/.dockerenv") or os.environ.get("RUNNING_IN_DOCKER", "").lower() in ("1", "true", "yes")
    if in_docker and host in ("localhost", "127.0.0.1", "::1"):
        return "host.docker.internal"
    return host


def get_sqlalchemy_url(db_type: str, details: dict, local_port: int = None) -> str:
    """
    Constructs an SQLAlchemy URL based on connection details.
    Allows overriding database host/port if a local SSH tunnel port is provided.
    """
    details_copy = dict(details)
    if local_port:
        details_copy['host'] = '127.0.0.1'
        details_copy['port'] = local_port
    else:
        db_type_lower_check = db_type.lower()
        # Snowflake/BigQuery are cloud services — never rewrite their account/host to host.docker.internal
        if db_type_lower_check not in ('snowflake', 'bigquery', 'databricks'):
            details_copy['host'] = _resolve_host(details_copy.get('host', ''))

    db_type_lower = db_type.lower()
    
    if db_type_lower == "postgresql":
        return f"postgresql://{details_copy.get('username')}:{details_copy.get('password')}@{details_copy.get('host')}:{details_copy.get('port', 5432)}/{details_copy.get('database')}"
    elif db_type_lower == "mysql":
        return f"mysql+pymysql://{details_copy.get('username')}:{details_copy.get('password')}@{details_copy.get('host')}:{details_copy.get('port', 3306)}/{details_copy.get('database')}"
    elif db_type_lower == "mssql":
        driver = details_copy.get('driver', 'ODBC Driver 17 for SQL Server').replace(' ', '+')
        return f"mssql+pyodbc://{details_copy.get('username')}:{details_copy.get('password')}@{details_copy.get('host')}:{details_copy.get('port', 1433)}/{details_copy.get('database')}?driver={driver}"
    elif db_type_lower == "azure_synapse":
        driver = details_copy.get('driver', 'ODBC Driver 17 for SQL Server').replace(' ', '+')
        return f"mssql+pyodbc://{details_copy.get('username')}:{details_copy.get('password')}@{details_copy.get('host')}:{details_copy.get('port', 1433)}/{details_copy.get('database')}?driver={driver}"
    elif db_type_lower == "oracle":
        return f"oracle+oracledb://{details_copy.get('username')}:{details_copy.get('password')}@{details_copy.get('host')}:{details_copy.get('port', 1521)}/?service_name={details_copy.get('service_name')}"
    elif db_type_lower == "snowflake":
        # Prefer explicit 'account' field; fall back to 'host'. Strip .snowflakecomputing.com if present.
        account = (details_copy.get('account') or details_copy.get('host') or '').strip()
        account = account.replace('.snowflakecomputing.com', '').rstrip('/')
        if not account:
            return None
        database = details_copy.get('database', '')
        schema = details_copy.get('schema', '')
        warehouse = details_copy.get('warehouse', '')
        role = details_copy.get('role', '')
        from urllib.parse import quote_plus
        user = quote_plus(details_copy.get('username') or '')
        password = quote_plus(details_copy.get('password') or '')
        # Path format: snowflake://user:pass@account/database/schema
        path = f"/{database}"
        if schema:
            path += f"/{schema}"
        url = f"snowflake://{user}:{password}@{account}{path}"
        params = []
        if warehouse:
            params.append(f"warehouse={quote_plus(warehouse)}")
        if role:
            params.append(f"role={quote_plus(role)}")
        if params:
            url += '?' + '&'.join(params)
        return url
    elif db_type_lower == "bigquery":
        return f"bigquery://{details_copy.get('database')}"
    elif db_type_lower == "databricks":
        access_token = details_copy.get('password', '')
        host = details_copy.get('host', '')
        port = details_copy.get('port', 443)
        database = details_copy.get('database', '')
        http_path = details_copy.get('http_path', '')

        url = f"databricks://token:{access_token}@{host}:{port}/{database}"
        if http_path:
            url += f"?http_path={http_path}"
        return url
    elif db_type_lower == "redshift":
        return f"postgresql://{details_copy.get('username')}:{details_copy.get('password')}@{details_copy.get('host')}:{details_copy.get('port', 5439)}/{details_copy.get('database')}"
    elif db_type_lower == "clickhouse":
        return f"clickhouse+native://{details_copy.get('username')}:{details_copy.get('password')}@{details_copy.get('host')}:{details_copy.get('port', 8123)}/{details_copy.get('database')}"
    elif db_type_lower == "cockroachdb":
        return f"cockroachdb://{details_copy.get('username')}:{details_copy.get('password')}@{details_copy.get('host')}:{details_copy.get('port', 26257)}/{details_copy.get('database')}"
    elif db_type_lower == "sqlite":
        db_file = details_copy.get('database', 'etl_saas.db')
        return f"sqlite:///{db_file}"
    elif db_type_lower == "dbt":
        db_file = details_copy.get('database', 'dbt_project.db')
        return f"sqlite:///{db_file}"
    return None

# ---------------------------------------------------------------------------
# Databricks-native helpers (use SHOW SQL, not SQLAlchemy reflection)
# ---------------------------------------------------------------------------

def _databricks_connect(details: dict):
    try:
        from databricks import sql as dbsql
    except ImportError:
        raise ImportError("databricks-sql-connector is not installed. Run: pip install databricks-sql-connector")
    return dbsql.connect(
        server_hostname=details.get('host', ''),
        http_path=details.get('http_path', ''),
        access_token=details.get('password', ''),
    )


def _databricks_fetch_schemas(details: dict) -> list:
    catalog = details.get('database', '').strip()
    with _databricks_connect(details) as conn:
        with conn.cursor() as cur:
            sql_cmd = f"SHOW SCHEMAS IN `{catalog}`" if catalog else "SHOW SCHEMAS"
            cur.execute(sql_cmd)
            # SHOW SCHEMAS returns one column: databaseName / namespace
            return [row[0] for row in cur.fetchall()]


def _databricks_fetch_tables(details: dict, schema: str) -> list:
    catalog = details.get('database', '').strip()
    with _databricks_connect(details) as conn:
        with conn.cursor() as cur:
            if catalog and schema:
                cur.execute(f"SHOW TABLES IN `{catalog}`.`{schema}`")
            elif schema:
                cur.execute(f"SHOW TABLES IN `{schema}`")
            else:
                cur.execute("SHOW TABLES")
            # SHOW TABLES returns: (namespace, tableName, isTemporary)
            return [row[1] for row in cur.fetchall()]


def _databricks_fetch_columns(details: dict, table_name: str) -> list:
    # table_name may be schema.table or catalog.schema.table
    with _databricks_connect(details) as conn:
        with conn.cursor() as cur:
            # Quote each part to handle names with special chars
            parts = [f"`{p}`" for p in table_name.split(".")]
            qualified = ".".join(parts)
            cur.execute(f"DESCRIBE {qualified}")
            rows = cur.fetchall()
            # DESCRIBE returns (col_name, data_type, comment)
            # Rows after '# Partition Information' or blank col_name are metadata — skip them
            columns = []
            for row in rows:
                col_name = row[0] if row[0] else ""
                if col_name.startswith("#") or col_name == "":
                    break
                columns.append(col_name)
            return columns


# ---------------------------------------------------------------------------
# Public fetch functions
# ---------------------------------------------------------------------------

def _databricks_fetch_catalogs(details: dict) -> list:
    try:
        with _databricks_connect(details) as conn:
            with conn.cursor() as cur:
                cur.execute("SHOW CATALOGS")
                return [row[0] for row in cur.fetchall()]
    except Exception:
        return []


def fetch_schemas(db_type: str, details: dict):
    cached = get_cached_item("schemas", db_type, details)
    if cached is not None:
        return cached

    if db_type.lower() == "databricks":
        try:
            catalog = details.get('database', '').strip()
            if not catalog:
                res = _databricks_fetch_catalogs(details)
                if res:
                    set_cached_item("schemas", db_type, details, res)
                    return res
            res = _databricks_fetch_schemas(details)
            set_cached_item("schemas", db_type, details, res)
            return res
        except Exception as e:
            print(f"[Databricks] Failed to fetch schemas: {e}")
            return []

    with ssh_tunnel_context(db_type, details) as local_port:
        url = get_sqlalchemy_url(db_type, details, local_port)
        if not url:
            return []
        try:
            engine = create_engine(url)
            inspector = inspect(engine)
            res = inspector.get_schema_names()
            set_cached_item("schemas", db_type, details, res)
            return res
        except Exception as e:
            print(f"Failed to fetch schemas: {e}")
            return []

def fetch_tables(db_type: str, details: dict, schema: str = None):
    db_type_lower = db_type.lower()
    if db_type_lower in ("sqlite", "dbt"):
        schema = None
    
    if db_type_lower == "file":
        raw_folder = details.get("folder_path") or details.get("database") or "test_files"
        folder = resolve_file_connection_path(raw_folder)
        try:
            os.makedirs(folder, mode=0o777, exist_ok=True)
            try:
                os.chmod(folder, 0o777)
            except Exception:
                pass
            # Create sample files if empty so it works immediately
            if not os.listdir(folder):
                import pandas as pd
                df_sample = pd.DataFrame([
                    {"id": 1, "name": "Admin User", "email": "admin@dequa.com", "role": "tenant_admin", "status": "ACTIVE"},
                    {"id": 2, "name": "Data Engineer", "email": "engineer@dequa.com", "role": "data_engineer", "status": "ACTIVE"},
                    {"id": 3, "name": "Super Admin", "email": "super@dequa.com", "role": "superadmin", "status": "ACTIVE"},
                    {"id": 4, "name": "Test User", "email": "test@dequa.com", "role": "viewer", "status": "ACTIVE"},
                ])
                df_sample.to_csv(os.path.join(folder, "customers.csv"), index=False)
                df_sample.to_json(os.path.join(folder, "orders.json"), orient="records", indent=2)

            return [f for f in os.listdir(folder) if f.endswith(('.csv', '.json', '.xlsx', '.xls'))]
        except Exception as e:
            print(f"Failed to fetch tables for file connection: {e}")
            return ["customers.csv", "orders.json"]

    if db_type_lower == "sftp":
        try:
            import io, paramiko
            _sftp_exts = ('.csv', '.json', '.xlsx', '.xls')
            in_docker = os.path.exists("/.dockerenv") or os.environ.get("RUNNING_IN_DOCKER", "").lower() in ("1", "true", "yes")
            host = details.get("host", "")
            if in_docker and host in ("localhost", "127.0.0.1", "::1"):
                host = "host.docker.internal"
            pkey = None
            if details.get("ssh_pkey"):
                pkey = paramiko.RSAKey.from_private_key(io.StringIO(details["ssh_pkey"]))
            client = paramiko.SSHClient()
            client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
            client.connect(hostname=host, port=int(details.get("port", 22)),
                           username=details.get("username", ""),
                           password=details.get("password") or None,
                           pkey=pkey, timeout=15)
            sftp = client.open_sftp()
            try:
                remote_path = (details.get("database") or ".").rstrip("/") or "."
                entries = sftp.listdir(remote_path)
                return [e for e in entries if e.lower().endswith(_sftp_exts)]
            finally:
                sftp.close()
                client.close()
        except Exception as e:
            print(f"Failed to list SFTP files: {e}")
            return []
            
    if db_type_lower == "api":
        # Predefined endpoints for test runs
        return ["users", "posts", "todos", "comments"]

    if db_type_lower == "s3":
        try:
            import boto3
            kwargs = {
                "aws_access_key_id": details.get("aws_access_key_id"),
                "aws_secret_access_key": details.get("aws_secret_access_key"),
                "region_name": details.get("aws_region", "us-east-1"),
            }
            if details.get("endpoint_url"):
                kwargs["endpoint_url"] = details["endpoint_url"]
            s3 = boto3.client("s3", **kwargs)
            bucket = details.get("bucket_name", "")
            prefix = details.get("prefix", "")
            paginator = s3.get_paginator("list_objects_v2")
            files = []
            for page in paginator.paginate(Bucket=bucket, Prefix=prefix, PaginationConfig={"MaxItems": 200}):
                for obj in page.get("Contents", []):
                    key = obj["Key"]
                    fname = key.split("/")[-1]
                    ext = fname.rsplit(".", 1)[-1].lower() if "." in fname else ""
                    if ext in ("csv", "json", "jsonl", "ndjson", "parquet") and fname:
                        files.append(key)
            return files or [f"{bucket}/{prefix}*.csv (no files found)"]
        except Exception as e:
            print(f"[S3] fetch_tables failed: {e}")
            return []

    if db_type_lower == "azure_blob":
        try:
            from azure.storage.blob import BlobServiceClient
            conn_str = details.get("connection_string")
            if conn_str:
                client = BlobServiceClient.from_connection_string(conn_str)
            else:
                account_name = details.get("account_name", "")
                account_key = details.get("account_key", "")
                client = BlobServiceClient(
                    account_url=f"https://{account_name}.blob.core.windows.net",
                    credential=account_key,
                )
            container_name = details.get("container_name", "")
            container_client = client.get_container_client(container_name)
            files = []
            for blob in container_client.list_blobs(name_starts_with=details.get("prefix", "")):
                fname = blob.name.split("/")[-1]
                ext = fname.rsplit(".", 1)[-1].lower() if "." in fname else ""
                if ext in ("csv", "json", "jsonl", "ndjson", "parquet") and fname:
                    files.append(blob.name)
            return files or [f"{container_name}/*.csv (no files found)"]
        except Exception as e:
            print(f"[AzureBlob] fetch_tables failed: {e}")
            return []

    if db_type_lower == "gcs":
        try:
            import json as _json
            from google.cloud import storage as gcs_storage
            from google.oauth2 import service_account
            creds_raw = details.get("credentials_json", "{}")
            if isinstance(creds_raw, str):
                creds_dict = _json.loads(creds_raw)
            else:
                creds_dict = creds_raw
            credentials = service_account.Credentials.from_service_account_info(creds_dict)
            client = gcs_storage.Client(project=details.get("project_id"), credentials=credentials)
            bucket_name = details.get("bucket_name", "")
            files = []
            for blob in client.list_blobs(bucket_name, prefix=details.get("prefix", ""), max_results=200):
                fname = blob.name.split("/")[-1]
                ext = fname.rsplit(".", 1)[-1].lower() if "." in fname else ""
                if ext in ("csv", "json", "jsonl", "ndjson", "parquet") and fname:
                    files.append(blob.name)
            return files or [f"{bucket_name}/*.csv (no files found)"]
        except Exception as e:
            print(f"[GCS] fetch_tables failed: {e}")
            return []

    if db_type_lower == "databricks":
        cached = get_cached_item("tables", db_type, details, schema)
        if cached is not None:
            return cached
        try:
            if not schema:
                # Fetch tables from all schemas (except information_schema)
                schemas_list = _databricks_fetch_schemas(details)
                res = []
                for s in schemas_list:
                    if s.lower() == "information_schema":
                        continue
                    tbls = _databricks_fetch_tables(details, s)
                    res.extend([f"{s}.{t}" for t in tbls])
            else:
                res = _databricks_fetch_tables(details, schema)
            set_cached_item("tables", db_type, details, res, schema)
            return res
        except Exception as e:
            print(f"[Databricks] Failed to fetch tables for schema '{schema}': {e}")
            return []

    cached = get_cached_item("tables", db_type, details, schema)
    if cached is not None:
        return cached

    with ssh_tunnel_context(db_type, details) as local_port:
        url = get_sqlalchemy_url(db_type, details, local_port)
        if not url:
            return []
        try:
            engine = create_engine(url)
            inspector = inspect(engine)
            if not schema:
                try:
                    all_schemas = inspector.get_schema_names()
                except Exception:
                    all_schemas = []
                
                db_type_lower = db_type.lower()
                if not all_schemas or db_type_lower in ("sqlite", "mysql", "dbt"):
                    res = inspector.get_table_names()
                else:
                    res = []
                    system_schemas = {
                        "information_schema", "pg_catalog", "pg_toast", "sys", "dbo_owner",
                        "performance_schema", "mysql", "db_owner", "db_accessadmin", 
                        "db_securityadmin", "db_ddladmin", "db_backupoperator", 
                        "db_datareader", "db_datawriter", "db_denydatareader", "db_denydatawriter"
                    }
                    for s in all_schemas:
                        s_lower = s.lower()
                        if s_lower in system_schemas or s_lower.startswith("pg_"):
                            continue
                        try:
                            tbls = inspector.get_table_names(schema=s)
                            res.extend([f"{s}.{t}" for t in tbls])
                        except Exception as exc:
                            logger.warning("Schema extraction skipped: %s", exc)
                    if not res:
                        res = inspector.get_table_names()
            else:
                res = inspector.get_table_names(schema=schema)
            set_cached_item("tables", db_type, details, res, schema)
            return res
        except Exception as e:
            print(f"Failed to fetch tables: {e}")
            return []

def fetch_columns(db_type: str, details: dict, table_name: str):
    db_type_lower = db_type.lower()
    
    if db_type_lower == "file":
        raw_folder = details.get("folder_path") or details.get("database") or "test_files"
        folder = resolve_file_connection_path(raw_folder)
        filepath = os.path.join(folder, table_name)
        try:
            import pandas as pd
            if table_name.endswith(".csv"):
                df = pd.read_csv(filepath, nrows=1)
                return [str(c).strip() for c in df.columns if str(c).strip()]
            elif table_name.endswith(".json"):
                df = pd.read_json(filepath, nrows=1)
                return [str(c).strip() for c in df.columns if str(c).strip()]
            elif table_name.endswith((".xlsx", ".xls")):
                df = pd.read_excel(filepath, nrows=1)
                return [str(c).strip() for c in df.columns if str(c).strip()]
        except Exception as e:
            print(f"Failed to read file headers for columns: {e}")
        return ["id", "name", "email", "role", "status"]

    if db_type_lower == "sftp":
        try:
            import io, paramiko, pandas as pd
            in_docker = os.path.exists("/.dockerenv") or os.environ.get("RUNNING_IN_DOCKER", "").lower() in ("1", "true", "yes")
            host = details.get("host", "")
            if in_docker and host in ("localhost", "127.0.0.1", "::1"):
                host = "host.docker.internal"
            pkey = None
            if details.get("ssh_pkey"):
                pkey = paramiko.RSAKey.from_private_key(io.StringIO(details["ssh_pkey"]))
            client = paramiko.SSHClient()
            client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
            client.connect(hostname=host, port=int(details.get("port", 22)),
                           username=details.get("username", ""),
                           password=details.get("password") or None,
                           pkey=pkey, timeout=15)
            sftp = client.open_sftp()
            try:
                remote_path = (details.get("database") or ".").rstrip("/") or "."
                buf = io.BytesIO()
                sftp.getfo(f"{remote_path}/{table_name}", buf)
                buf.seek(0)
                ext = table_name.rsplit(".", 1)[-1].lower() if "." in table_name else ""
                if ext == "csv":
                    df = pd.read_csv(buf, nrows=1)
                elif ext == "json":
                    df = pd.read_json(buf, nrows=1)
                else:
                    df = pd.read_excel(buf, nrows=1)
                return list(df.columns)
            finally:
                sftp.close()
                client.close()
        except Exception as e:
            print(f"Failed to fetch SFTP columns for '{table_name}': {e}")
        return []

    if db_type_lower == "api":
        base_url = details.get("base_url", "https://jsonplaceholder.typicode.com").rstrip("/")
        url = f"{base_url}/{table_name.lstrip('/')}"
        try:
            import requests
            resp = requests.get(url, timeout=3.0)
            if resp.status_code == 200:
                data = resp.json()
                if isinstance(data, list) and len(data) > 0:
                    return list(data[0].keys())
                elif isinstance(data, dict):
                    return list(data.keys())
        except Exception as e:
            print(f"Failed to fetch columns from API {url}: {e}")
        return ["id", "name", "email", "role", "status"]

    if db_type_lower in ("s3", "azure_blob", "gcs"):
        try:
            import io
            import pandas as pd
            ext = table_name.rsplit(".", 1)[-1].lower() if "." in table_name else ""
            file_bytes = None

            if db_type_lower == "s3":
                import boto3
                kwargs = {
                    "aws_access_key_id": details.get("aws_access_key_id"),
                    "aws_secret_access_key": details.get("aws_secret_access_key"),
                    "region_name": details.get("aws_region", "us-east-1"),
                }
                if details.get("endpoint_url"):
                    kwargs["endpoint_url"] = details["endpoint_url"]
                s3 = boto3.client("s3", **kwargs)
                bucket = details.get("bucket_name", "")
                obj = s3.get_object(Bucket=bucket, Key=table_name, Range="bytes=0-16384")
                file_bytes = obj["Body"].read()

            elif db_type_lower == "azure_blob":
                from azure.storage.blob import BlobServiceClient
                conn_str = details.get("connection_string")
                if conn_str:
                    client = BlobServiceClient.from_connection_string(conn_str)
                else:
                    account_name = details.get("account_name", "")
                    account_key = details.get("account_key", "")
                    client = BlobServiceClient(
                        account_url=f"https://{account_name}.blob.core.windows.net",
                        credential=account_key,
                    )
                container_name = details.get("container_name", "")
                blob_client = client.get_blob_client(container=container_name, blob=table_name)
                file_bytes = blob_client.download_blob(offset=0, length=16384).readall()

            elif db_type_lower == "gcs":
                import json as _json
                from google.cloud import storage as gcs_storage
                from google.oauth2 import service_account
                creds_raw = details.get("credentials_json", "{}")
                if isinstance(creds_raw, str):
                    creds_dict = _json.loads(creds_raw)
                else:
                    creds_dict = creds_raw
                credentials = service_account.Credentials.from_service_account_info(creds_dict)
                gcs_client = gcs_storage.Client(project=details.get("project_id"), credentials=credentials)
                bucket_name = details.get("bucket_name", "")
                blob = gcs_client.bucket(bucket_name).blob(table_name)
                file_bytes = blob.download_as_bytes(start=0, end=16383)

            if file_bytes is not None:
                buf = io.BytesIO(file_bytes)
                if ext == "csv":
                    df = pd.read_csv(buf, nrows=1, on_bad_lines="skip")
                elif ext in ("json", "jsonl", "ndjson"):
                    try:
                        df = pd.read_json(buf, nrows=1)
                    except Exception:
                        df = pd.read_json(buf, lines=True, nrows=1)
                elif ext == "parquet":
                    import pyarrow.parquet as pq
                    pf = pq.ParquetFile(buf)
                    df = pf.read_row_group(0).to_pandas().head(1)
                else:
                    return ["column1", "column2", "value"]
                return list(df.columns)
        except Exception as e:
            print(f"[CloudStorage] fetch_columns failed for '{table_name}': {e}")
        return ["column1", "column2", "value"]

    if db_type_lower == "databricks":
        cached = get_cached_item("columns", db_type, details, table_name)
        if cached is not None:
            return cached
        try:
            res = _databricks_fetch_columns(details, table_name)
            set_cached_item("columns", db_type, details, res, table_name)
            return res
        except Exception as e:
            print(f"[Databricks] Failed to fetch columns for '{table_name}': {e}")
            return []

    table_stripped = table_name.strip()
    is_query = table_stripped.lower().startswith("select") or (table_stripped.startswith("(") and "select" in table_stripped.lower())
    
    if is_query:
        query_str = table_stripped if table_stripped.startswith("(") else f"({table_stripped})"
        with ssh_tunnel_context(db_type, details) as local_port:
            url = get_sqlalchemy_url(db_type, details, local_port)
            if not url:
                return []
            try:
                engine = create_engine(url)
                with engine.connect() as conn:
                    res = conn.execute(text(f"SELECT * FROM {query_str} AS subq LIMIT 0"))
                    return list(res.keys())
            except Exception as e:
                print(f"Failed to fetch columns from query: {e}")
                return []

    schema = None
    if "." in table_name:
        parts = table_name.split(".", 1)
        schema = parts[0]
        table_name = parts[1]

    with ssh_tunnel_context(db_type, details) as local_port:
        url = get_sqlalchemy_url(db_type, details, local_port)
        if not url:
            return []
        try:
            engine = create_engine(url)
            inspector = inspect(engine)
            columns = inspector.get_columns(table_name, schema=schema)
            res = [col['name'] for col in columns]
            set_cached_item("columns", db_type, details, res, f"{schema}.{table_name}")
            return res
        except Exception as e:
            print(f"Failed to fetch columns for {schema}.{table_name}: {e}")
            return []


def fetch_columns_with_types(db_type: str, details: dict, table_name: str) -> list:
    """Returns [{name, data_type}] for each column. data_type is a normalized uppercase string."""
    db_type_lower = db_type.lower()

    if db_type_lower == "file":
        raw_folder = details.get("folder_path") or details.get("database") or "test_files"
        folder = resolve_file_connection_path(raw_folder)
        filepath = os.path.join(folder, table_name)
        try:
            import pandas as pd
            if table_name.endswith(".csv"):
                df = pd.read_csv(filepath, nrows=1)
            elif table_name.endswith(".json"):
                df = pd.read_json(filepath, nrows=1)
            elif table_name.endswith((".xlsx", ".xls")):
                df = pd.read_excel(filepath, nrows=1)
            else:
                raise ValueError("Unsupported file type")
            _dtype_map = [
                ('datetime64', 'TIMESTAMP'), ('datetime', 'TIMESTAMP'),
                ('int64', 'INTEGER'), ('int32', 'INTEGER'), ('int16', 'INTEGER'), ('int8', 'INTEGER'),
                ('float64', 'FLOAT'), ('float32', 'FLOAT'),
                ('bool', 'BOOLEAN'),
            ]
            result = []
            for col, dtype in df.dtypes.items():
                dtype_str = str(dtype).lower()
                mapped = 'VARCHAR'
                for key, val in _dtype_map:
                    if key in dtype_str:
                        mapped = val
                        break
                result.append({"name": str(col).strip(), "data_type": mapped})
            return result
        except Exception as e:
            print(f"Failed to read file headers with types: {e}")
        return [{"name": n, "data_type": "VARCHAR"} for n in ["id", "name", "email", "role", "status"]]

    if db_type_lower == "sftp":
        try:
            import io, paramiko, pandas as pd
            in_docker = os.path.exists("/.dockerenv") or os.environ.get("RUNNING_IN_DOCKER", "").lower() in ("1", "true", "yes")
            host = details.get("host", "")
            if in_docker and host in ("localhost", "127.0.0.1", "::1"):
                host = "host.docker.internal"
            pkey = None
            if details.get("ssh_pkey"):
                pkey = paramiko.RSAKey.from_private_key(io.StringIO(details["ssh_pkey"]))
            client = paramiko.SSHClient()
            client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
            client.connect(hostname=host, port=int(details.get("port", 22)),
                           username=details.get("username", ""),
                           password=details.get("password") or None,
                           pkey=pkey, timeout=15)
            sftp = client.open_sftp()
            try:
                remote_path = (details.get("database") or ".").rstrip("/") or "."
                buf = io.BytesIO()
                sftp.getfo(f"{remote_path}/{table_name}", buf)
                buf.seek(0)
                ext = table_name.rsplit(".", 1)[-1].lower() if "." in table_name else ""
                if ext == "csv":
                    df = pd.read_csv(buf, nrows=1)
                elif ext == "json":
                    df = pd.read_json(buf, nrows=1)
                else:
                    df = pd.read_excel(buf, nrows=1)
                _dtype_map = [
                    ('datetime64', 'TIMESTAMP'), ('datetime', 'TIMESTAMP'),
                    ('int64', 'INTEGER'), ('int32', 'INTEGER'), ('float64', 'FLOAT'), ('float32', 'FLOAT'),
                    ('bool', 'BOOLEAN'),
                ]
                result = []
                for col, dtype in df.dtypes.items():
                    dtype_str = str(dtype).lower()
                    mapped = 'VARCHAR'
                    for k, v in _dtype_map:
                        if k in dtype_str:
                            mapped = v
                            break
                    result.append({"name": col, "data_type": mapped})
                return result
            finally:
                sftp.close()
                client.close()
        except Exception as e:
            print(f"Failed to fetch SFTP column types for '{table_name}': {e}")
        return []

    if db_type_lower == "api":
        base_url = details.get("base_url", "https://jsonplaceholder.typicode.com").rstrip("/")
        url = f"{base_url}/{table_name.lstrip('/')}"
        try:
            import requests
            resp = requests.get(url, timeout=3.0)
            if resp.status_code == 200:
                data = resp.json()
                items = data if isinstance(data, list) and data else [data] if isinstance(data, dict) else []
                if items:
                    return [{"name": k, "data_type": "VARCHAR"} for k in items[0].keys()]
        except Exception as e:
            print(f"Failed to fetch columns with types from API {url}: {e}")
        return [{"name": n, "data_type": "VARCHAR"} for n in ["id", "name", "email", "role", "status"]]

    if db_type_lower == "databricks":
        try:
            with _databricks_connect(details) as conn:
                with conn.cursor() as cur:
                    parts = [f"`{p}`" for p in table_name.split(".")]
                    qualified = ".".join(parts)
                    cur.execute(f"DESCRIBE {qualified}")
                    rows = cur.fetchall()
                    result = []
                    for row in rows:
                        col_name = row[0] if row[0] else ""
                        if col_name.startswith("#") or col_name == "":
                            break
                        result.append({"name": col_name, "data_type": str(row[1]).split("(")[0].upper() if row[1] else "VARCHAR"})
                    return result
        except Exception as e:
            print(f"[Databricks] Failed to fetch columns with types for '{table_name}': {e}")
            return []

    table_stripped = table_name.strip()
    is_query = table_stripped.lower().startswith("select") or (table_stripped.startswith("(") and "select" in table_stripped.lower())
    
    if is_query:
        query_str = table_stripped if table_stripped.startswith("(") else f"({table_stripped})"
        with ssh_tunnel_context(db_type, details) as local_port:
            url = get_sqlalchemy_url(db_type, details, local_port)
            if not url:
                return []
            try:
                engine = create_engine(url)
                with engine.connect() as conn:
                    res = conn.execute(text(f"SELECT * FROM {query_str} AS subq LIMIT 0"))
                    return [{"name": k, "data_type": "VARCHAR"} for k in res.keys()]
            except Exception as e:
                print(f"Failed to fetch columns with types from query: {e}")
                return []

    # SQL databases via SQLAlchemy
    schema = None
    if "." in table_name:
        parts = table_name.split(".", 1)
        schema = parts[0]
        table_name = parts[1]

    with ssh_tunnel_context(db_type, details) as local_port:
        url = get_sqlalchemy_url(db_type, details, local_port)
        if not url:
            return []
        try:
            engine = create_engine(url)
            inspector = inspect(engine)
            columns = inspector.get_columns(table_name, schema=schema)
            return [
                {"name": col['name'], "data_type": type(col['type']).__name__.upper()}
                for col in columns
            ]
        except Exception as e:
            print(f"Failed to fetch columns with types for {schema}.{table_name}: {e}")
            return []


def fetch_columns_metadata(db_type: str, details: dict, table_name: str):
    """
    E22: Automatically tag PII fields based on regex checks on the column name on extraction.
    """
    columns = fetch_columns(db_type, details, table_name)
    res = []
    
    # Simple regex rules to auto-detect PII labels
    for col in columns:
        col_lower = col.lower()
        pii_tag = None
        if "email" in col_lower:
            pii_tag = "EMAIL"
        elif "phone" in col_lower or "telephone" in col_lower or "mobile" in col_lower:
            pii_tag = "PHONE"
        elif "ssn" in col_lower or "social" in col_lower or "security" in col_lower:
            pii_tag = "SSN"
        elif "card" in col_lower or "credit" in col_lower or "cc_num" in col_lower:
            pii_tag = "CREDIT_CARD"
        elif "ip_address" in col_lower or "ipaddr" in col_lower:
            pii_tag = "IP_ADDRESS"
        elif "address" in col_lower or "street" in col_lower or "zip" in col_lower or "postal" in col_lower:
            pii_tag = "ADDRESS"
        elif "gender" in col_lower or "sex" in col_lower or "demographic" in col_lower:
            pii_tag = "DEMOGRAPHIC"
            
        res.append({
            "name": col,
            "pii_tag": pii_tag,
            "has_pii": pii_tag is not None
        })
    return res

