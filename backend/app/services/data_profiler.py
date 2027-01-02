"""
Phase 10 (AT1 / AT7): Table data profiler and distribution drift detection.

AT1 — profile_table(): per-column null %, distinct count, min/max/avg, top
values, and inferred semantic type (email, phone, date, id, currency, ...).
The profile is the raw material for AI rule suggestion (AT2), dbt test
generation (AT4), SLA contract drafting (AT5), and synthetic data (AT11).

AT7 — compute_drift(): Population Stability Index + Kolmogorov–Smirnov
comparison of column distributions between two tables. Catches data that is
still "valid" per rules but has changed shape (silent upstream changes).

Profiling strategy: a single COUNT(1) push-down for the true row count, then
an up-to-`sample_limit` row sample loaded through pandas. Statistics computed
on the sample are labeled as sampled when sample < total.
"""

import math
import re
from typing import Any, Dict, List, Optional

import pandas as pd

_SAFE_IDENTIFIER_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def _validate_table_name(table_name: str) -> str:
    """
    Allow only simple identifiers: table or schema.table.
    Reject query-like input and any characters outside [A-Za-z0-9_].
    """
    if not isinstance(table_name, str):
        raise ValueError("Invalid table name")

    value = table_name.strip()
    if not value:
        raise ValueError("Invalid table name")

    parts = value.split(".")
    if len(parts) not in (1, 2):
        raise ValueError("Invalid table name")

    for part in parts:
        if not _SAFE_IDENTIFIER_RE.match(part):
            raise ValueError("Invalid table name")

    return value

def _reflected_table(table_name: str, engine) -> Any:
    """Reflect a validated identifier so SQLAlchemy quotes and binds it safely."""
    from sqlalchemy import MetaData, Table

    parts = table_name.split(".")
    if len(parts) == 2:
        schema, name = parts
        return Table(name, MetaData(), schema=schema, autoload_with=engine)
    return Table(parts[0], MetaData(), autoload_with=engine)

SEMANTIC_PATTERNS = [
    ("email", re.compile(r"^[\w.+-]+@[\w-]+\.[\w.-]+$")),
    ("url", re.compile(r"^https?://", re.IGNORECASE)),
    ("uuid", re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.IGNORECASE)),
    ("phone", re.compile(r"^\+?[\d\s().-]{7,20}$")),
    ("date", re.compile(r"^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?")),
    ("date", re.compile(r"^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$")),
    ("currency", re.compile(r"^[\$€£¥]\s?-?[\d.,]+$|^-?[\d.,]+\s?(USD|EUR|GBP|INR)$")),
    ("zip_code", re.compile(r"^\d{5}(-\d{4})?$")),
    ("ip_address", re.compile(r"^\d{1,3}(\.\d{1,3}){3}$")),
]

PII_COLUMN_HINTS = re.compile(
    r"(ssn|social_sec|email|phone|mobile|passport|credit_card|card_number|salary|dob|birth|address|first_name|last_name|full_name)",
    re.IGNORECASE,
)


def _load_sample_df(conn_model, table_name: str, limit: int = 5000) -> pd.DataFrame:
    """Load up to `limit` rows from any supported connection type into pandas."""
    table_name = _validate_table_name(table_name)
    db_type = (conn_model.db_type or "").lower()

    if db_type == "api":
        import requests
        base_url = (conn_model.connection_details or {}).get("base_url", "").rstrip("/")
        if base_url:
            resp = requests.get(f"{base_url}/{table_name.lstrip('/')}", timeout=8.0)
            resp.raise_for_status()
            data = resp.json()
            rows = data if isinstance(data, list) else [data]
            return pd.DataFrame(rows[:limit])
        return pd.DataFrame()

    if db_type == "file":
        from app.services.validation_engine import _DuckDBFileEngine
        engine = _DuckDBFileEngine(conn_model.connection_details)
        with engine.connect() as conn:
            from app.services.validation_engine import _qt
            return conn.execute(f'SELECT * FROM {_qt(table_name, "file")} LIMIT ?', [int(limit)]).df()

    from app.services.validation_engine import _engine_ctx
    from sqlalchemy import select
    with _engine_ctx(conn_model) as engine:
        table = _reflected_table(table_name, engine)
        # LIMIT is not universal (MSSQL/Synapse use TOP) — let pandas chunk instead
        with engine.connect() as conn:
            it = pd.read_sql(select(table).limit(int(limit)), conn, chunksize=int(limit))
            for chunk in it:
                return chunk
    return pd.DataFrame()


def _count_rows(conn_model, table_name: str) -> Optional[int]:
    table_name = _validate_table_name(table_name)
    db_type = (conn_model.db_type or "").lower()
    try:
        if db_type == "file":
            from app.services.validation_engine import _DuckDBFileEngine
            engine = _DuckDBFileEngine(conn_model.connection_details)
            with engine.connect() as conn:
                from app.services.validation_engine import _qt
                return int(conn.execute(f'SELECT COUNT(1) FROM {_qt(table_name, "file")}').fetchone()[0])
        if db_type == "api":
            return None
        from app.services.validation_engine import _engine_ctx
        from sqlalchemy import func, select
        with _engine_ctx(conn_model) as engine:
            with engine.connect() as conn:
                table = _reflected_table(table_name, engine)
                row = conn.execute(select(func.count()).select_from(table)).fetchone()
                return int(row[0]) if row else None
    except Exception:
        return None


def _infer_semantic_type(col_name: str, values: List[str]) -> Optional[str]:
    """Vote on a semantic type from up to 50 non-null string samples."""
    if not values:
        return None
    name = col_name.lower()
    if re.search(r"(^|_)(id|key|pk)$", name):
        return "identifier"
    votes: Dict[str, int] = {}
    for v in values[:50]:
        for sem, pattern in SEMANTIC_PATTERNS:
            if pattern.match(str(v).strip()):
                votes[sem] = votes.get(sem, 0) + 1
                break
    if votes:
        best, count = max(votes.items(), key=lambda kv: kv[1])
        if count >= max(3, len(values[:50]) * 0.6):
            return best
    return None


def profile_table(conn_model, table_name: str, sample_limit: int = 5000) -> Dict[str, Any]:
    """AT1: Build a column-by-column statistical profile of a table."""
    table_name = _validate_table_name(table_name)
    df = _load_sample_df(conn_model, table_name, sample_limit)
    total_rows = _count_rows(conn_model, table_name)
    sampled = len(df)

    columns: List[Dict[str, Any]] = []
    for col in df.columns:
        series = df[col]
        non_null = series.dropna()
        null_count = int(series.isna().sum())
        distinct = int(non_null.nunique())
        entry: Dict[str, Any] = {
            "name": str(col),
            "dtype": str(series.dtype),
            "null_count": null_count,
            "null_percent": round(null_count / sampled * 100, 2) if sampled else 0.0,
            "distinct_count": distinct,
            "distinct_percent": round(distinct / sampled * 100, 2) if sampled else 0.0,
            "is_unique": bool(sampled > 0 and distinct == sampled - null_count and null_count == 0),
            "pii_suspect": bool(PII_COLUMN_HINTS.search(str(col))),
        }

        numeric = pd.to_numeric(non_null, errors="coerce").dropna()
        is_numeric = len(non_null) > 0 and len(numeric) >= len(non_null) * 0.95
        if is_numeric and len(numeric) > 0:
            entry.update({
                "inferred_type": "numeric",
                "min": float(numeric.min()),
                "max": float(numeric.max()),
                "mean": round(float(numeric.mean()), 4),
                "std_dev": round(float(numeric.std()), 4) if len(numeric) > 1 else 0.0,
                "negative_count": int((numeric < 0).sum()),
                "zero_count": int((numeric == 0).sum()),
            })
        else:
            str_vals = non_null.astype(str)
            entry["inferred_type"] = "string"
            if len(str_vals) > 0:
                lengths = str_vals.str.len()
                entry.update({
                    "min_length": int(lengths.min()),
                    "max_length": int(lengths.max()),
                    "blank_count": int((str_vals.str.strip() == "").sum()),
                })
            sem = _infer_semantic_type(str(col), str_vals.head(50).tolist())
            if sem:
                entry["semantic_type"] = sem

        # Top values — only meaningful for low-cardinality columns
        if 0 < distinct <= 20 and sampled > 0:
            top = non_null.astype(str).value_counts().head(10)
            entry["top_values"] = [{"value": k, "count": int(v)} for k, v in top.items()]
            entry["is_low_cardinality"] = True
        else:
            entry["is_low_cardinality"] = False

        columns.append(entry)

    return {
        "table": table_name,
        "connection_id": conn_model.id,
        "db_type": conn_model.db_type,
        "total_rows": total_rows,
        "sampled_rows": sampled,
        "is_sampled": bool(total_rows is not None and total_rows > sampled),
        "columns": columns,
    }


# --------------------------------------------------------------------------- #
# AT7: Distribution drift — PSI + Kolmogorov–Smirnov                          #
# --------------------------------------------------------------------------- #

def _psi(expected: pd.Series, actual: pd.Series, buckets: int = 10) -> Optional[float]:
    """Population Stability Index over decile buckets of the expected series."""
    expected = pd.to_numeric(expected, errors="coerce").dropna()
    actual = pd.to_numeric(actual, errors="coerce").dropna()
    if len(expected) < 10 or len(actual) < 10:
        return None
    try:
        edges = expected.quantile([i / buckets for i in range(buckets + 1)]).values
        edges[0], edges[-1] = -math.inf, math.inf
        edges = pd.unique(pd.Series(edges))
        if len(edges) < 3:
            return None
        e_pct = pd.cut(expected, edges).value_counts(normalize=True).sort_index()
        a_pct = pd.cut(actual, edges).value_counts(normalize=True).sort_index()
        psi = 0.0
        for e, a in zip(e_pct.values, a_pct.values):
            e, a = max(float(e), 1e-4), max(float(a), 1e-4)
            psi += (a - e) * math.log(a / e)
        return round(psi, 4)
    except Exception:
        return None


def _ks_statistic(expected: pd.Series, actual: pd.Series) -> Optional[float]:
    """Two-sample KS statistic (max ECDF distance) — no scipy dependency."""
    expected = pd.to_numeric(expected, errors="coerce").dropna().sort_values()
    actual = pd.to_numeric(actual, errors="coerce").dropna().sort_values()
    if len(expected) < 10 or len(actual) < 10:
        return None
    all_vals = pd.concat([expected, actual]).unique()
    cdf_e = expected.searchsorted(all_vals, side="right") / len(expected)
    cdf_a = actual.searchsorted(all_vals, side="right") / len(actual)
    return round(float(abs(cdf_e - cdf_a).max()), 4)


def _categorical_drift(expected: pd.Series, actual: pd.Series) -> Optional[float]:
    """PSI over category frequencies for non-numeric columns."""
    e_counts = expected.dropna().astype(str).value_counts(normalize=True)
    a_counts = actual.dropna().astype(str).value_counts(normalize=True)
    if len(e_counts) == 0 or len(a_counts) == 0 or len(e_counts) > 100:
        return None
    cats = set(e_counts.index) | set(a_counts.index)
    psi = 0.0
    for c in cats:
        e = max(float(e_counts.get(c, 0)), 1e-4)
        a = max(float(a_counts.get(c, 0)), 1e-4)
        psi += (a - e) * math.log(a / e)
    return round(psi, 4)


def compute_drift(
    source_conn, source_table: str,
    target_conn, target_table: str,
    columns: Optional[List[str]] = None,
    sample_limit: int = 5000,
) -> Dict[str, Any]:
    """
    AT7: Compare per-column distributions between source and target tables.
    PSI verdicts: <0.1 stable, 0.1–0.25 moderate drift, >0.25 significant.
    """
    src_df = _load_sample_df(source_conn, source_table, sample_limit)
    tgt_df = _load_sample_df(target_conn, target_table, sample_limit)

    shared = [c for c in src_df.columns if c in tgt_df.columns]
    if columns:
        wanted = {c.lower() for c in columns}
        shared = [c for c in shared if str(c).lower() in wanted]

    results: List[Dict[str, Any]] = []
    for col in shared:
        s, t = src_df[col], tgt_df[col]
        numeric_s = pd.to_numeric(s.dropna(), errors="coerce").dropna()
        is_numeric = len(s.dropna()) > 0 and len(numeric_s) >= len(s.dropna()) * 0.95

        if is_numeric:
            psi = _psi(s, t)
            ks = _ks_statistic(s, t)
            kind = "numeric"
        else:
            psi = _categorical_drift(s, t)
            ks = None
            kind = "categorical"

        if psi is None:
            verdict = "insufficient_data"
        elif psi < 0.1:
            verdict = "stable"
        elif psi < 0.25:
            verdict = "moderate_drift"
        else:
            verdict = "significant_drift"

        results.append({
            "column": str(col),
            "kind": kind,
            "psi": psi,
            "ks_statistic": ks,
            "verdict": verdict,
            "source_nulls_pct": round(float(s.isna().mean() * 100), 2) if len(s) else 0.0,
            "target_nulls_pct": round(float(t.isna().mean() * 100), 2) if len(t) else 0.0,
        })

    drifted = [r for r in results if r["verdict"] in ("moderate_drift", "significant_drift")]
    return {
        "source_table": source_table,
        "target_table": target_table,
        "sampled_rows": {"source": len(src_df), "target": len(tgt_df)},
        "columns_compared": len(results),
        "drifted_columns": len(drifted),
        "overall_verdict": (
            "significant_drift" if any(r["verdict"] == "significant_drift" for r in results)
            else "moderate_drift" if drifted else "stable"
        ),
        "results": results,
    }
