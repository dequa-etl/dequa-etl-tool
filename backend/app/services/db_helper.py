"""
Database Helper Utility for Production Services
Provides shared database access, schema reflection, table inspection,
and JSON-safe serialization of PostgreSQL records.
"""

from typing import Any, Dict, List, Optional
from datetime import datetime, date
from decimal import Decimal
import uuid
from sqlalchemy import text
from app.database.session import SessionLocal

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

def execute_raw_sql(sql_query: str, params: Optional[Dict[str, Any]] = None, max_rows: int = 500) -> List[Dict[str, Any]]:
    """Executes a SELECT query on PostgreSQL and returns a list of serialized row dicts."""
    db = get_db_session()
    try:
        result = db.execute(text(sql_query), params or {})
        columns = list(result.keys())
        rows = result.fetchmany(max_rows)
        return [serialize_row(dict(zip(columns, row))) for row in rows]
    except Exception as e:
        print(f"execute_raw_sql error on query [{sql_query}]: {e}")
        return []
    finally:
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
