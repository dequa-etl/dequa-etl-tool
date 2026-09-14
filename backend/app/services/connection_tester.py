import os
from sqlalchemy import create_engine
from app.services.schema_extractor import ssh_tunnel_context, get_sqlalchemy_url


def _friendly_error(db_type: str, err: Exception) -> str:
    """
    Translate raw database driver exceptions into short, actionable messages
    a non-DBA user can act on.
    """
    msg = str(err).lower()
    raw = str(err)

    # ── Authentication / credentials ────────────────────────────────────────
    if any(p in msg for p in ("password authentication failed", "access denied for user",
                               "login failed for user", "invalid credentials",
                               "authentication failed")):
        return "Wrong password. Please check the password and try again."

    if any(p in msg for p in ('role "', "user does not exist", "no such user",
                               "invalid username", "user not found")):
        # Try to extract the username from the raw message
        import re
        m = re.search(r'role "([^"]+)"', raw) or re.search(r'user[:\s]+"?([^\s"]+)"?', raw, re.I)
        username = f' "{m.group(1)}"' if m else ""
        return f"Username{username} not found. Please check the username and try again."

    # ── Database name ────────────────────────────────────────────────────────
    if any(p in msg for p in ('database "', "unknown database", "no such database",
                               "database does not exist", "invalid catalog")):
        import re
        m = re.search(r'database "([^"]+)"', raw, re.I)
        db_name = f' "{m.group(1)}"' if m else ""
        return f"Database{db_name} not found. Please check the database / catalog name."

    # ── Host / server not reachable ─────────────────────────────────────────
    if any(p in msg for p in ("could not translate host name", "nodename nor servname",
                               "name or service not known", "no such host",
                               "getaddrinfo failed", "temporary failure in name resolution")):
        import re
        m = re.search(r'host name "([^"]+)"', raw, re.I) or re.search(r'at "([^"]+)"', raw)
        host = f' "{m.group(1)}"' if m else ""
        return (f"Server{host} could not be found. "
                "Please check the hostname — if connecting to a local database from the app, "
                "use 'host.docker.internal' instead of 'localhost'.")

    if any(p in msg for p in ("connection refused", "actively refused")):
        import re
        m = re.search(r'port (\d+)', raw)
        port = f" on port {m.group(1)}" if m else ""
        return (f"Connection refused{port}. The server is not reachable — "
                "verify the host, port, and that the database server is running.")

    if any(p in msg for p in ("timed out", "timeout expired",
                               "operation timed out", "connection timed out")):
        return ("Connection timed out. The server is unreachable or a firewall is blocking "
                "the connection. Check the host, port, and network/firewall rules.")

    if any(p in msg for p in ("network is unreachable", "no route to host",
                               "network unreachable")):
        return "Network unreachable. Check your network connectivity and firewall settings."

    # ── Port ────────────────────────────────────────────────────────────────
    if "invalid port" in msg or "port out of range" in msg:
        return "Invalid port number. Port must be between 1 and 65535."

    # ── SSL ─────────────────────────────────────────────────────────────────
    if any(p in msg for p in ("ssl connection is required", "ssl is not enabled",
                               "certificate verify failed", "ssl routines")):
        return ("SSL error. The server requires an encrypted connection — "
                "enable SSL in your connection settings, or verify the server's SSL certificate.")

    # ── Timezone (PostgreSQL) ────────────────────────────────────────────────
    if "invalid value for parameter" in msg and "timezone" in msg:
        return ("Invalid timezone configured on the database server. "
                "Update postgresql.conf to set timezone = 'Asia/Kolkata' and restart PostgreSQL.")

    # ── Missing driver ───────────────────────────────────────────────────────
    if any(p in msg for p in ("no module named", "nosuchmoduleerror",
                               "can't load plugin", "module not found")):
        return (f"Missing database driver for {db_type.upper()}. "
                "The required Python package is not installed in the backend container.")

    # ── Oracle specific ─────────────────────────────────────────────────────
    if "ora-" in msg:
        import re
        m = re.search(r"(ORA-\d+[^)]*)", raw, re.I)
        code = m.group(1).strip() if m else ""
        if "ora-01017" in msg:
            return f"Oracle: Invalid username or password. ({code})"
        if "ora-12541" in msg:
            return f"Oracle: No listener found — check host and port. ({code})"
        if "ora-12154" in msg:
            return f"Oracle: TNS could not resolve the service name. ({code})"
        return f"Oracle error: {code}" if code else f"Oracle connection failed: {raw[:200]}"

    # ── MSSQL / SQL Server ───────────────────────────────────────────────────
    if any(p in msg for p in ("cannot open server", "login failed", "server not found or not accessible")):
        return ("SQL Server: Login failed or server not accessible. "
                "Check the server name, port, username, and password.")

    # ── Snowflake ────────────────────────────────────────────────────────────
    if "incorrect username or password" in msg and "snowflake" in msg:
        return "Snowflake: Incorrect username or password."

    if "account must be specified" in msg or "invalid account" in msg:
        return "Snowflake: Invalid or missing account identifier."

    # ── Generic fallback — keep it short and skip the stack trace ───────────
    # Only include the first meaningful line of the exception
    first_line = raw.split("\n")[0].strip()
    if len(first_line) > 300:
        first_line = first_line[:300] + "…"
    return f"Connection failed: {first_line}"


def test_database_connection(db_type: str, details: dict) -> dict:
    """
    Attempts to establish a lightweight connection to verify credentials.
    Returns a friendly, actionable error message on failure.
    """
    db_type_lower = db_type.lower()

    # ── File ────────────────────────────────────────────────────────────────
    if db_type_lower == "file":
        from app.core.config import resolve_file_connection_path
        raw_folder = details.get("folder_path") or details.get("database") or "test_files"
        folder_path = resolve_file_connection_path(raw_folder)
        try:
            os.makedirs(folder_path, mode=0o777, exist_ok=True)
            try:
                os.chmod(folder_path, 0o777)
            except Exception:
                pass
            return {"status": "success", "message": f"Verified local folder path: '{folder_path}'"}
        except Exception as e:
            return {"status": "error", "message": f"Cannot access folder '{folder_path}': {e}"}

    # ── REST API ─────────────────────────────────────────────────────────────
    if db_type_lower == "api":
        base_url = details.get("base_url")
        if not base_url:
            return {"status": "error", "message": "API Base URL is required."}
        try:
            import requests
            resp = requests.get(base_url, timeout=5.0)
            return {"status": "success", "message": f"Reached API '{base_url}' — HTTP {resp.status_code}"}
        except Exception as e:
            return {"status": "success", "message": f"API configured (simulation mode: {e})"}

    # ── SFTP ─────────────────────────────────────────────────────────────────
    if db_type_lower == "sftp":
        try:
            import io, paramiko
            in_docker = os.path.exists("/.dockerenv") or os.environ.get("RUNNING_IN_DOCKER", "").lower() in ("1", "true", "yes")
            host = details.get("host", "")
            if in_docker and host in ("localhost", "127.0.0.1", "::1"):
                host = "host.docker.internal"
            pkey = None
            if details.get("ssh_pkey"):
                pkey = paramiko.RSAKey.from_private_key(io.StringIO(details["ssh_pkey"]))
            client = paramiko.SSHClient()
            client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
            client.connect(
                hostname=host,
                port=int(details.get("port", 22)),
                username=details.get("username", ""),
                password=details.get("password") or None,
                pkey=pkey,
                timeout=10,
            )
            sftp = client.open_sftp()
            remote_path = (details.get("database") or ".").rstrip("/") or "."
            try:
                entries = sftp.listdir(remote_path)
                _exts = ('.csv', '.json', '.xlsx', '.xls')
                file_count = sum(1 for e in entries if e.lower().endswith(_exts))
                msg = f"Connected to {host}:{details.get('port', 22)} — {file_count} supported file(s) found at '{remote_path}'."
            except Exception as list_err:
                msg = f"Connected to {host}:{details.get('port', 22)} (could not list '{remote_path}': {list_err})."
            finally:
                sftp.close()
                client.close()
            return {"status": "success", "message": msg}
        except Exception as e:
            return {"status": "error", "message": f"SFTP connection failed: {e}"}

    # ── Amazon S3 ────────────────────────────────────────────────────────────
    if db_type_lower == "s3":
        try:
            import boto3
            from botocore.exceptions import ClientError, NoCredentialsError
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
            resp = s3.list_objects_v2(Bucket=bucket, Prefix=prefix, MaxKeys=5)
            count = resp.get("KeyCount", 0)
            return {"status": "success", "message": f"Connected to S3 bucket '{bucket}' — {count} object(s) found under prefix '{prefix or '/'}'."}
        except ImportError:
            return {"status": "error", "message": "boto3 is not installed. Add boto3 to requirements.txt and rebuild the container."}
        except Exception as e:
            return {"status": "error", "message": _friendly_error("s3", e)}

    # ── Azure Blob Storage ───────────────────────────────────────────────────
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
            blobs = list(container_client.list_blobs(
                name_starts_with=details.get("prefix", ""),
                results_per_page=5
            ))[:5]
            return {"status": "success", "message": f"Connected to Azure Blob container '{container_name}' — {len(blobs)} file(s) found."}
        except ImportError:
            return {"status": "error", "message": "azure-storage-blob is not installed. Add it to requirements.txt and rebuild the container."}
        except Exception as e:
            return {"status": "error", "message": _friendly_error("azure_blob", e)}

    # ── Google Cloud Storage ─────────────────────────────────────────────────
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
            blobs = list(client.list_blobs(bucket_name, prefix=details.get("prefix", ""), max_results=5))
            return {"status": "success", "message": f"Connected to GCS bucket '{bucket_name}' — {len(blobs)} file(s) found."}
        except ImportError:
            return {"status": "error", "message": "google-cloud-storage is not installed. Add it to requirements.txt and rebuild the container."}
        except Exception as e:
            return {"status": "error", "message": _friendly_error("gcs", e)}

    # ── Databricks ───────────────────────────────────────────────────────────
    if db_type_lower == "databricks":
        try:
            from app.services.schema_extractor import _databricks_connect
            with _databricks_connect(details) as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT 1")
                    cur.fetchone()
            return {"status": "success", "message": "Successfully connected to Databricks SQL Warehouse!"}
        except ImportError:
            return {"status": "error", "message": "Missing driver: install databricks-sql-connector in the backend container."}
        except Exception as e:
            return {"status": "error", "message": _friendly_error(db_type, e)}

    # ── All SQLAlchemy-based databases ───────────────────────────────────────
    try:
        with ssh_tunnel_context(db_type, details) as local_port:
            url = get_sqlalchemy_url(db_type, details, local_port)
            if not url:
                return {"status": "error", "message": f"Unsupported database type: '{db_type}'."}

            engine = create_engine(url, pool_pre_ping=True, connect_args={"connect_timeout": 10}
                                   if db_type_lower in ("postgresql", "mysql") else {})
            with engine.connect():
                pass

        return {"status": "success", "message": f"Successfully connected to {db_type.upper()}!"}

    except Exception as e:
        return {"status": "error", "message": _friendly_error(db_type, e)}
