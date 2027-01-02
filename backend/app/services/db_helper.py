"""
Database Helper Utility for Production Services
Provides shared database access, schema reflection, table inspection,
and JSON-safe serialization of PostgreSQL records.
"""

from typing import Any, Dict, List, Optional
from datetime import datetime, date
from decimal import Decimal
import logging
import re
import uuid
from sqlalchemy import text
from app.database.session import SessionLocal

logger = logging.getLogger(__name__)

def get_db_session():
    """Returns a standalone database session. Remember to close it."""
    return SessionLocal()

def serialize_row(row_dict: Dict[str, Any]) -> Dict[str, Any]:
    """Converts Decimal, datetime, date, UUID to JSON-compatible Python primitives."""
    clean = {}
    for k, v in row_dict.items():
        if isinstance(v, Decimal):
            clean[k] = float(v)
        elif isinstance(v, (datetime, date)):
            clean[k] = v.isoformat()
        elif isinstance(v, uuid.UUID):
            clean[k] = str(v)
        elif isinstance(v, bytes):
            clean[k] = v.decode("utf-8", errors="replace")
        else:
            clean[k] = v
    return clean

# Only read-only statement keywords may reach the shared application database.
_READ_ONLY_KEYWORDS = {"SELECT", "WITH", "EXPLAIN"}


def _strip_sql_comments(sql_query: str) -> str:
    """Remove /* */ and -- comments so the first-keyword gate cannot be bypassed."""
    s = sql_query or ""
    result: List[str] = []
    index = 0
    while index < len(s):
        if s.startswith("/*", index):
            end = s.find("*/", index + 2)
            if end < 0:
                break
            result.append(" ")
            index = end + 2
            continue
        if s.startswith("--", index):
            end = s.find("\n", index + 2)
            if end < 0:
                break
            result.append(" ")
            index = end
            continue
        result.append(s[index])
        index += 1
    return "".join(result)


def _split_statements(sql_query: str) -> List[str]:
    """Split on top-level semicolons, ignoring those inside quotes."""
    clean = _strip_sql_comments(sql_query or "")
    parts: List[str] = []
    buf: List[str] = []
    quote = None
    for ch in clean:
        if quote is not None:
            buf.append(ch)
            if ch == quote:
                quote = None
        elif ch in ("'", '"', "`"):
            quote = ch
            buf.append(ch)
        elif ch == ";":
            parts.append("".join(buf))
            buf = []
        else:
            buf.append(ch)
    parts.append("".join(buf))
    return [p.strip() for p in parts if p.strip()]


def assert_read_only_sql(sql_query: str) -> None:
    """Reject statements whose first keyword is not SELECT/WITH/EXPLAIN.

    Raised before any query engine runs user-supplied SQL so a caller can
    never DELETE/UPDATE/DROP/COPY against the shared app database. Every
    statement in a multi-statement string is checked.
    """
    statements = _split_statements(sql_query or "")
    if not statements:
        raise ValueError("Query is empty.")
    for stmt in statements:
        m = re.match(r"[A-Za-z]+", stmt)
        first_keyword = m.group(0).upper() if m else ""
        if first_keyword not in _READ_ONLY_KEYWORDS:
            raise ValueError(
                "Only read-only queries are allowed (each statement's first "
                "keyword must be SELECT, WITH, or EXPLAIN)."
            )


def execute_raw_sql(sql_query: str, params: Optional[Dict[str, Any]] = None, max_rows: int = 500) -> List[Dict[str, Any]]:
    """Executes a read-only SELECT/WITH/EXPLAIN query on PostgreSQL and returns a
    list of serialized row dicts.

    The statement is keyword-gated and the connection is forced read-only for
    the duration of the call, so arbitrary (mutating) SQL can never run against
    the shared app database.
    """
    assert_read_only_sql(sql_query)
    db = get_db_session()
    dialect = db.bind.dialect.name if db.bind is not None else ""
    sqlite_query_only = False
    try:
        if dialect == "sqlite":
            db.execute(text("PRAGMA query_only = ON"))
            sqlite_query_only = True
        elif dialect == "postgresql":
            db.execute(text("SET TRANSACTION READ ONLY"))
        result = db.execute(text(sql_query), params or {})
        columns = list(result.keys())
        rows = result.fetchmany(max_rows)
        return [serialize_row(dict(zip(columns, row))) for row in rows]
    except Exception as e:
        logger.exception("execute_raw_sql error on query [%s]: %s", str(sql_query)[:200], e)
        return []
    finally:
        if sqlite_query_only:
            try:
                db.execute(text("PRAGMA query_only = OFF"))
            except Exception:
                pass
        db.close()

def get_table_columns(table_name: str) -> List[Dict[str, Any]]:
    """Returns column metadata (name, type, is_nullable) for a table from PostgreSQL information_schema."""
    sql = """
        SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = :t
        ORDER BY ordinal_position;
    """
    rows = execute_raw_sql(sql, {"t": table_name})
    return [
        {
            "name": r["column_name"],
            "type": r["data_type"].upper(),
            "nullable": r["is_nullable"] == "YES",
            "default": r["column_default"]
        }
        for r in rows
    ]

def get_public_tables() -> List[Dict[str, Any]]:
    """Returns all public tables in PostgreSQL with row count and disk size."""
    sql = """
        SELECT
            t.table_name,
            COALESCE(c.reltuples::bigint, 0) as estimated_rows,
            pg_size_pretty(pg_total_relation_size(quote_ident(t.table_name))) as total_size,
            pg_total_relation_size(quote_ident(t.table_name)) as size_bytes
        FROM information_schema.tables t
        LEFT JOIN pg_class c ON c.relname = t.table_name
        WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
        ORDER BY t.table_name;
    """
    return execute_raw_sql(sql)
