from sqlalchemy import create_engine, inspect
import time
import os
import json
import redis
from typing import Dict, Tuple, Any
from contextlib import contextmanager
from app.core.config import settings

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
    return f"aegis:cache:{prefix}:{db_type}:{host}:{port}:{database}:{username}:{service_name}:{args_str}"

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

def get_sqlalchemy_url(db_type: str, details: dict, local_port: int = None) -> str:
    """
    Constructs an SQLAlchemy URL based on connection details.
    Allows overriding database host/port if a local SSH tunnel port is provided.
    """
    details_copy = dict(details)
    if local_port:
        details_copy['host'] = '127.0.0.1'
        details_copy['port'] = local_port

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
        return f"snowflake://{details_copy.get('username')}:{details_copy.get('password')}@{details_copy.get('host')}/{details_copy.get('database')}"
    elif db_type_lower == "bigquery":
        return f"bigquery://{details_copy.get('database')}"
    elif db_type_lower == "databricks":
        return f"databricks://{details_copy.get('host')}:{details_copy.get('port', 443)}/{details_copy.get('database')}"
    elif db_type_lower == "sqlite":
        db_file = details_copy.get('database', 'etl_saas.db')
        return f"sqlite:///{db_file}"
    elif db_type_lower == "dbt":
        db_file = details_copy.get('database', 'dbt_project.db')
        return f"sqlite:///{db_file}"
    return None

def fetch_schemas(db_type: str, details: dict):
    cached = get_cached_item("schemas", db_type, details)
    if cached is not None:
        return cached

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
            return ["public"]

def fetch_tables(db_type: str, details: dict, schema: str = None):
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
            res = inspector.get_table_names(schema=schema)
            set_cached_item("tables", db_type, details, res, schema)
            return res
        except Exception as e:
            print(f"Failed to fetch tables in schema {schema}: {e}")
            return []

def fetch_columns(db_type: str, details: dict, table_name: str):
    cached = get_cached_item("columns", db_type, details, table_name)
    if cached is not None:
        return cached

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

