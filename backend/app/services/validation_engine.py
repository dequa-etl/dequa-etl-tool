import json
import pandas as pd
from datetime import datetime
from contextlib import contextmanager
from sqlalchemy.orm import Session
from sqlalchemy import create_engine, text, inspect as sa_inspect

from app.database import models
from app.services.schema_extractor import get_sqlalchemy_url, ssh_tunnel_context
from app.agents.crew import ETLAgentCrew

_FILE_API = {"file", "api"}


# ---------------------------------------------------------------------------
# Push-down SQL helpers
# ---------------------------------------------------------------------------

def _q(identifier: str, db_type: str) -> str:
    """Quote a single identifier (column name) for the DB dialect."""
    if db_type.lower() in ("mysql", "databricks"):
        return f"`{identifier}`"
    return f'"{identifier}"'


def _qt(table: str, db_type: str) -> str:
    """Quote a possibly schema-qualified table reference.
    Produces `schema`.`table` (Databricks/MySQL) or "schema"."table" (others)."""
    q = (lambda x: f"`{x}`") if db_type.lower() in ("mysql", "databricks") else (lambda x: f'"{x}"')
    if "." in table:
        schema, tbl = table.split(".", 1)
        return f"{q(schema)}.{q(tbl)}"
    return q(table)


# ---------------------------------------------------------------------------
# Databricks native engine adapter (avoids SQLAlchemy dialect dependency)
# ---------------------------------------------------------------------------

class _DatabricksResultProxy:
    def __init__(self, cur):
        self._cur = cur

    def fetchone(self):
        return self._cur.fetchone()

    def fetchmany(self, size=1):
        return self._cur.fetchmany(size)


class _DatabricksConnAdapter:
    def __init__(self, raw_conn):
        self._raw_conn = raw_conn

    def execute(self, stmt):
        sql_str = stmt.text if hasattr(stmt, "text") else str(stmt)
        cur = self._raw_conn.cursor()
        cur.execute(sql_str)
        return _DatabricksResultProxy(cur)


class _DatabricksEngineAdapter:
    """Wraps the native databricks-sql-connector, holding a single persistent connection
    for the lifetime of a validation job to avoid per-query HTTPS session overhead."""

    def __init__(self, details: dict):
        self._details = details
        self._conn = None
        self._ctx = None

    def __enter__(self):
        from app.services.schema_extractor import _databricks_connect
        self._ctx = _databricks_connect(self._details)
        self._conn = self._ctx.__enter__()
        return self

    def __exit__(self, *args):
        if self._ctx:
            self._ctx.__exit__(*args)
            self._ctx = None
            self._conn = None

    @contextmanager
    def connect(self):
        yield _DatabricksConnAdapter(self._conn)


@contextmanager
def _engine_ctx(db_conn: models.DataConnection):
    if db_conn.db_type.lower() == "databricks":
        with _DatabricksEngineAdapter(db_conn.connection_details) as adapter:
            yield adapter
        return
    with ssh_tunnel_context(db_conn.db_type, db_conn.connection_details) as local_port:
        url = get_sqlalchemy_url(db_conn.db_type, db_conn.connection_details, local_port)
        if not url:
            raise ValueError(f"Unsupported db_type: {db_conn.db_type}")
        yield create_engine(url)


def _scalar(engine, sql: str) -> int:
    with engine.connect() as conn:
        row = conn.execute(text(sql)).fetchone()
        return int(row[0]) if row and row[0] is not None else 0


def _fetchmany(engine, sql: str, n: int = 5) -> list:
    with engine.connect() as conn:
        return conn.execute(text(sql)).fetchmany(n)


def _col_names(engine, table_name: str) -> list:
    if isinstance(engine, _DatabricksEngineAdapter):
        try:
            parts = [f"`{p}`" for p in table_name.split(".")]
            with engine.connect() as conn:
                result = conn.execute(text(f"DESCRIBE {'.'.join(parts)}"))
                rows = result.fetchmany(1000)
                columns = []
                for row in rows:
                    name = row[0] if row[0] else ""
                    if name.startswith("#") or not name:
                        break
                    columns.append(name)
                return columns
        except Exception:
            return []
    insp = sa_inspect(engine)
    schema, tbl = None, table_name
    if "." in table_name:
        schema, tbl = table_name.split(".", 1)
    try:
        return [c["name"] for c in insp.get_columns(tbl, schema=schema)]
    except Exception:
        return []


# ---------------------------------------------------------------------------
# Main executor
# ---------------------------------------------------------------------------

def execute_validation_job(job_id: int, db: Session):
    """
    Executes an ETL pipeline validation job.

    Strategy:
      - File / API connections: load into pandas (inherently small data).
      - Database connections: push-down SQL only — no SELECT * is ever issued.
        Aggregates (COUNT, SUM, MIN, MAX, DISTINCT) run directly on the DB so
        the job scales to any table size.

    NOTE: Row-level comparison (full outer join diff) is a planned future feature.
          For cross-DB orphan detection today we compare row counts + aggregates.
          Same-DB orphan detection uses a push-down LEFT JOIN.
    """
    job = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_id).first()
    if not job:
        print(f"Validation Job ID {job_id} not found.")
        return

    job.status = "running"
    job.started_at = datetime.utcnow()
    db.commit()

    pipeline   = job.pipeline
    tenant_id  = job.tenant_id
    source_conn = db.query(models.DataConnection).filter(models.DataConnection.id == pipeline.source_conn_id).first()
    target_conn = db.query(models.DataConnection).filter(models.DataConnection.id == pipeline.target_conn_id).first()

    anomalies        = []
    logs             = []
    mismatch_samples = []
    total_failed_rows = 0
    src_count        = 0

    def log(msg: str):
        print(f"[Job {job_id}] {msg}")
        logs.append(msg)

    def add_result(**kwargs):
        db.add(models.ValidationResult(job_id=job_id, tenant_id=tenant_id, **kwargs))

    log(f"Starting execution for Pipeline: '{pipeline.name}' (ID: {pipeline.id})")

    try:
        if not source_conn or not target_conn:
            raise ValueError("Source or Target connection details are missing.")
        if not pipeline.source_table or not pipeline.target_table:
            raise ValueError("Source or Target table names are missing from the pipeline config.")

        key_cols    = pipeline.key_columns or []
        compare_cols = pipeline.compare_columns or []
        src_table   = pipeline.source_table
        tgt_table   = pipeline.target_table
        src_type    = source_conn.db_type.lower()
        tgt_type    = target_conn.db_type.lower()

        # ------------------------------------------------------------------ #
        # FILE / API path — pandas (these are always small datasets)          #
        # ------------------------------------------------------------------ #
        if src_type in _FILE_API or tgt_type in _FILE_API:
            log("File or API connection detected — using pandas-based validation.")

            def load_file_api(conn: models.DataConnection, table_name: str) -> pd.DataFrame:
                db_type_lower = conn.db_type.lower()
                if db_type_lower == "file":
                    import os
                    folder   = conn.connection_details.get("folder_path", "test_files")
                    filepath = os.path.join(folder, table_name)
                    os.makedirs(folder, exist_ok=True)
                    if not os.path.exists(filepath):
                        log(f"File '{filepath}' not found. Generating sample dataset...")
                        df_sample = pd.DataFrame([
                            {"id": 1, "name": "Admin User",    "email": "admin@aegis.com",    "role": "tenant_admin",   "status": "ACTIVE"},
                            {"id": 2, "name": "Data Engineer", "email": "engineer@aegis.com", "role": "data_engineer",  "status": "ACTIVE"},
                            {"id": 3, "name": "Super Admin",   "email": "super@aegis.com",    "role": "superadmin",     "status": "ACTIVE"},
                            {"id": 4, "name": "Test User",     "email": "test@aegis.com",     "role": "viewer",         "status": "ACTIVE"},
                        ])
                        if table_name.endswith(".csv"):
                            df_sample.to_csv(filepath, index=False)
                        elif table_name.endswith(".json"):
                            df_sample.to_json(filepath, orient="records", indent=2)
                        else:
                            df_sample.to_csv(filepath, index=False)
                    if table_name.endswith(".csv"):
                        return pd.read_csv(filepath)
                    elif table_name.endswith(".json"):
                        return pd.read_json(filepath)
                    elif table_name.endswith((".xlsx", ".xls")):
                        return pd.read_excel(filepath)
                    return pd.read_csv(filepath)

                if db_type_lower == "api":
                    import requests
                    base_url = conn.connection_details.get("base_url", "https://jsonplaceholder.typicode.com").rstrip("/")
                    url      = f"{base_url}/{table_name.lstrip('/')}"
                    headers  = {}
                    if conn.connection_details.get("headers"):
                        try:
                            headers = json.loads(conn.connection_details.get("headers"))
                        except Exception:
                            pass
                    token = conn.connection_details.get("token")
                    if token:
                        headers["Authorization"] = f"Bearer {token}"
                    resp = requests.get(url, headers=headers, timeout=5.0)
                    resp.raise_for_status()
                    data = resp.json()
                    data_key = conn.connection_details.get("data_key")
                    if data_key and isinstance(data, dict) and data_key in data:
                        data = data[data_key]
                    if isinstance(data, list):
                        return pd.DataFrame(data)
                    elif isinstance(data, dict):
                        return pd.DataFrame([data])
                    raise ValueError(f"API JSON is not an array or object: {type(data)}")

                raise ValueError(f"load_file_api called for unsupported type: {db_type_lower}")

            df_source = load_file_api(source_conn, src_table)
            df_target = load_file_api(target_conn, tgt_table)
            src_count = len(df_source)

            log(f"Loaded source={src_count} rows, target={len(df_target)} rows.")

            _run_pandas_checks(
                job_id, tenant_id, pipeline, db,
                df_source, df_target, key_cols, compare_cols,
                anomalies, mismatch_samples, log, add_result,
            )
            total_failed_rows = len({s["key"] for s in mismatch_samples})

        # ------------------------------------------------------------------ #
        # DATABASE path — push-down SQL (scales to any row count)            #
        # ------------------------------------------------------------------ #
        else:
            with _engine_ctx(source_conn) as src_eng, _engine_ctx(target_conn) as tgt_eng:
                qs  = lambda col: _q(col,  src_type)   # noqa: E731  quote column (source)
                qt  = lambda col: _q(col,  tgt_type)   # noqa: E731  quote column (target)
                qts = lambda tbl: _qt(tbl, src_type)   # noqa: E731  quote table  (source)
                qtt = lambda tbl: _qt(tbl, tgt_type)   # noqa: E731  quote table  (target)

                # --- Check A: Schema ---
                log("Executing Schema Validation...")
                src_cols = _col_names(src_eng, src_table)
                tgt_cols = _col_names(tgt_eng, tgt_table)

                add_result(
                    metric_name="schema_columns_count",
                    source_value=str(len(src_cols)),
                    target_value=str(len(tgt_cols)),
                    is_anomaly=False,
                )
                missing_keys_src = [c for c in key_cols if c not in src_cols]
                missing_keys_tgt = [c for c in key_cols if c not in tgt_cols]
                if missing_keys_src or missing_keys_tgt:
                    anomalies.append(f"Missing key columns. Source missing: {missing_keys_src}, Target missing: {missing_keys_tgt}")
                    add_result(
                        metric_name="missing_key_columns",
                        source_value=str(missing_keys_src),
                        target_value=str(missing_keys_tgt),
                        is_anomaly=True,
                    )

                # --- Check B: Row count ---
                log("Executing Row Count Reconciliation...")
                src_count = _scalar(src_eng, f"SELECT COUNT(*) FROM {qts(src_table)}")
                tgt_count = _scalar(tgt_eng, f"SELECT COUNT(*) FROM {qtt(tgt_table)}")
                diff      = abs(src_count - tgt_count)
                is_anomaly = diff > 0
                if is_anomaly:
                    anomalies.append(f"Row count mismatch! Source: {src_count:,}, Target: {tgt_count:,} (Difference: {diff:,})")
                    total_failed_rows += diff
                add_result(
                    metric_name="row_count",
                    source_value=str(src_count),
                    target_value=str(tgt_count),
                    is_anomaly=is_anomaly,
                )
                log(f"Source={src_count:,} rows, Target={tgt_count:,} rows (push-down COUNT).")

                # --- Check C: Null & Duplicate checks on key columns ---
                # Batched: one query per side covers all key columns at once.
                if key_cols:
                    log("Executing Null & Duplicate Checks on Key Columns...")
                    for side, eng, tbl, cols, qfn, qtfn in [
                        ("source", src_eng, src_table, src_cols, qs, qts),
                        ("target", tgt_eng, tgt_table, tgt_cols, qt, qtt),
                    ]:
                        valid_cols = [c for c in key_cols if c in cols]
                        if not valid_cols:
                            continue

                        # Build: null_col1, dup_col1, null_col2, dup_col2, ...
                        parts = []
                        for col in valid_cols:
                            parts.append(f"SUM(CASE WHEN {qfn(col)} IS NULL THEN 1 ELSE 0 END)")
                            parts.append(f"COUNT(*) - COUNT(DISTINCT {qfn(col)})")
                        try:
                            rows = _fetchmany(eng, f"SELECT {', '.join(parts)} FROM {qtfn(tbl)}", n=1)
                            row = rows[0] if rows else [0] * len(parts)
                        except Exception as e:
                            log(f"  Null/dup batch query failed ({side}): {e}")
                            row = [0] * len(parts)

                        for i, col in enumerate(valid_cols):
                            null_cnt = int(row[i * 2] or 0)
                            dup_cnt  = int(row[i * 2 + 1] or 0)

                            if null_cnt > 0 or dup_cnt > 0:
                                anomalies.append(
                                    f"{side.title()} Key Column '{col}' has {null_cnt:,} nulls and {dup_cnt:,} duplicates."
                                )
                                total_failed_rows += null_cnt + dup_cnt

                                if null_cnt > 0 and len(mismatch_samples) < 10:
                                    mismatch_samples.append({
                                        "key": "NULL", "column": col,
                                        "source_value": str(null_cnt) if side == "source" else "N/A",
                                        "target_value": str(null_cnt) if side == "target" else "N/A",
                                        "type": f"Null Key ({side.title()})",
                                    })
                                if dup_cnt > 0 and len(mismatch_samples) < 10:
                                    try:
                                        dup_rows = _fetchmany(eng,
                                            f"SELECT {qfn(col)}, COUNT(*) FROM {qtfn(tbl)} GROUP BY {qfn(col)} HAVING COUNT(*) > 1 LIMIT 5")
                                        for r in dup_rows[:3]:
                                            mismatch_samples.append({
                                                "key": str(r[0]), "column": col,
                                                "source_value": "Duplicate" if side == "source" else "N/A",
                                                "target_value": "Duplicate" if side == "target" else "N/A",
                                                "type": f"Duplicate Key ({side.title()})",
                                            })
                                    except Exception:
                                        pass

                            add_result(
                                metric_name=f"{side}_key_{col}_nulls",
                                source_value=str(null_cnt) if side == "source" else "0",
                                target_value=str(null_cnt) if side == "target" else "0",
                                is_anomaly=null_cnt > 0,
                            )
                            add_result(
                                metric_name=f"{side}_key_{col}_duplicates",
                                source_value=str(dup_cnt) if side == "source" else "0",
                                target_value=str(dup_cnt) if side == "target" else "0",
                                is_anomaly=dup_cnt > 0,
                            )

                # --- Check D: Column Aggregate Reconciliation ---
                # Batched: one query per side for all compare columns (COUNT/DISTINCT/MIN/MAX),
                # plus one batched SUM query per side (skipped silently for non-numeric cols).
                if compare_cols:
                    log("Executing Column Aggregate Reconciliation (batched push-down)...")
                    same_db = (source_conn.id == target_conn.id)

                    valid_pairs = []
                    for item in compare_cols:
                        sc = item if isinstance(item, str) else item.get("source")
                        tc = item if isinstance(item, str) else item.get("target")
                        if sc not in src_cols or tc not in tgt_cols:
                            log(f"  Skipping {sc}/{tc}: column not found in schema.")
                        else:
                            valid_pairs.append((sc, tc))

                    if valid_pairs:
                        src_agg_parts = []
                        tgt_agg_parts = []
                        for sc, tc in valid_pairs:
                            src_agg_parts += [f"COUNT({qs(sc)})", f"COUNT(DISTINCT {qs(sc)})", f"MIN({qs(sc)})", f"MAX({qs(sc)})"]
                            tgt_agg_parts += [f"COUNT({qt(tc)})", f"COUNT(DISTINCT {qt(tc)})", f"MIN({qt(tc)})", f"MAX({qt(tc)})"]

                        try:
                            src_agg_row = _fetchmany(src_eng, f"SELECT {', '.join(src_agg_parts)} FROM {qts(src_table)}", n=1)
                            tgt_agg_row = _fetchmany(tgt_eng, f"SELECT {', '.join(tgt_agg_parts)} FROM {qtt(tgt_table)}", n=1)
                            src_agg = src_agg_row[0] if src_agg_row else None
                            tgt_agg = tgt_agg_row[0] if tgt_agg_row else None
                        except Exception as e:
                            log(f"  Batch aggregate query failed: {e}")
                            src_agg = tgt_agg = None

                        # Batched SUM (fails silently for non-numeric columns)
                        src_sums: dict = {}
                        tgt_sums: dict = {}
                        try:
                            s_sum_row = _fetchmany(src_eng,
                                f"SELECT {', '.join(f'SUM({qs(sc)})' for sc, _ in valid_pairs)} FROM {qts(src_table)}", n=1)
                            t_sum_row = _fetchmany(tgt_eng,
                                f"SELECT {', '.join(f'SUM({qt(tc)})' for _, tc in valid_pairs)} FROM {qtt(tgt_table)}", n=1)
                            if s_sum_row and t_sum_row:
                                for i, (sc, tc) in enumerate(valid_pairs):
                                    if s_sum_row[0][i] is not None:
                                        src_sums[sc] = float(s_sum_row[0][i])
                                    if t_sum_row[0][i] is not None:
                                        tgt_sums[tc] = float(t_sum_row[0][i])
                        except Exception:
                            pass

                        if src_agg and tgt_agg:
                            for i, (sc, tc) in enumerate(valid_pairs):
                                off = i * 4
                                s_cnt, s_dist, s_min, s_max = src_agg[off], src_agg[off+1], src_agg[off+2], src_agg[off+3]
                                t_cnt, t_dist, t_min, t_max = tgt_agg[off], tgt_agg[off+1], tgt_agg[off+2], tgt_agg[off+3]
                                s_sum = src_sums.get(sc)
                                t_sum = tgt_sums.get(tc)

                                mismatches = []
                                if int(s_cnt or 0) != int(t_cnt or 0):
                                    mismatches.append(f"count={s_cnt} vs {t_cnt}")
                                if int(s_dist or 0) != int(t_dist or 0):
                                    mismatches.append(f"distinct={s_dist} vs {t_dist}")
                                if s_sum is not None and t_sum is not None:
                                    if round(s_sum, 4) != round(t_sum, 4):
                                        mismatches.append(f"sum={s_sum} vs {t_sum}")
                                if str(s_min) != str(t_min):
                                    mismatches.append(f"min={s_min} vs {t_min}")
                                if str(s_max) != str(t_max):
                                    mismatches.append(f"max={s_max} vs {t_max}")

                                is_anomaly = bool(mismatches)
                                if is_anomaly:
                                    anomalies.append(f"Aggregate mismatch on {sc}→{tc}: {'; '.join(mismatches)}")
                                    total_failed_rows += abs(int(s_cnt or 0) - int(t_cnt or 0))
                                    for m in mismatches:
                                        log(f"  {sc}→{tc}: {m}")
                                    if len(mismatch_samples) < 10:
                                        mismatch_samples.append({
                                            "key": f"{sc}→{tc}", "column": sc,
                                            "source_value": f"cnt={s_cnt} dist={s_dist}" + (f" sum={s_sum}" if s_sum is not None else ""),
                                            "target_value": f"cnt={t_cnt} dist={t_dist}" + (f" sum={t_sum}" if t_sum is not None else ""),
                                            "type": "Aggregate Mismatch",
                                        })

                                add_result(
                                    metric_name=f"agg_{sc}_vs_{tc}",
                                    source_value=f"cnt={s_cnt} dist={s_dist}" + (f" sum={s_sum}" if s_sum is not None else ""),
                                    target_value=f"cnt={t_cnt} dist={t_dist}" + (f" sum={t_sum}" if t_sum is not None else ""),
                                    is_anomaly=is_anomaly,
                                )

                    # Same-DB: orphan detection via LEFT JOIN push-down
                    if same_db and key_cols:
                        log("Executing orphan row detection (same-DB LEFT JOIN push-down)...")
                        join_cond = " AND ".join(f"s.{qs(k)} = t.{qt(k)}" for k in key_cols)
                        pk = key_cols[0]
                        try:
                            missing_in_tgt = _scalar(src_eng,
                                f"SELECT COUNT(*) FROM {qts(src_table)} s LEFT JOIN {qtt(tgt_table)} t ON {join_cond} WHERE t.{qt(pk)} IS NULL")
                            missing_in_src = _scalar(tgt_eng,
                                f"SELECT COUNT(*) FROM {qtt(tgt_table)} t LEFT JOIN {qts(src_table)} s ON {join_cond} WHERE s.{qs(pk)} IS NULL")

                            if missing_in_tgt > 0:
                                anomalies.append(f"Found {missing_in_tgt:,} rows in Source missing from Target.")
                                total_failed_rows += missing_in_tgt
                                add_result(
                                    metric_name="missing_in_target_row_count",
                                    source_value=str(missing_in_tgt), target_value="0", is_anomaly=True,
                                )
                                try:
                                    samples = _fetchmany(src_eng,
                                        f"SELECT s.{qs(pk)} FROM {qts(src_table)} s LEFT JOIN {qtt(tgt_table)} t ON {join_cond} WHERE t.{qt(pk)} IS NULL LIMIT 5")
                                    for r in samples[:3]:
                                        if len(mismatch_samples) < 10:
                                            mismatch_samples.append({
                                                "key": str(r[0]), "column": "Row Ingestion",
                                                "source_value": "Present", "target_value": "Missing",
                                                "type": "Orphan In Source",
                                            })
                                except Exception:
                                    pass

                            if missing_in_src > 0:
                                anomalies.append(f"Found {missing_in_src:,} orphan rows in Target not present in Source.")
                                total_failed_rows += missing_in_src
                                add_result(
                                    metric_name="orphan_in_target_row_count",
                                    source_value="0", target_value=str(missing_in_src), is_anomaly=True,
                                )
                        except Exception as e:
                            log(f"Orphan detection query failed: {e}")

                    elif not same_db and key_cols:
                        log("Cross-DB orphan detection skipped — full row-level comparison is a planned future feature. Row count difference already captured above.")

                # --- Check E: Column Quality Rules (push-down) ---
                rules = pipeline.validation_rules or []
                if rules:
                    log(f"Executing {len(rules)} Column-Level Quality Rules (push-down)...")
                    for rule in rules:
                        col        = rule.get("column")
                        rule_type  = rule.get("rule")
                        constraint = rule.get("value")
                        target     = rule.get("target", "Source")

                        sides = []
                        if target in ["Source", "Both"]:
                            sides.append(("Source", src_eng, src_table, src_cols, qs, qts))
                        if target in ["Target", "Both"]:
                            sides.append(("Target", tgt_eng, tgt_table, tgt_cols, qt, qtt))

                        for side_name, eng, tbl, cols, qfn, qtfn in sides:
                            if col not in cols:
                                log(f"  Warning: '{col}' not found in {side_name}. Skipping.")
                                continue

                            fail_count = 0
                            try:
                                if rule_type == "not_null":
                                    fail_count = _scalar(eng, f"SELECT COUNT(*) FROM {qtfn(tbl)} WHERE {qfn(col)} IS NULL")
                                elif rule_type == "unique":
                                    fail_count = _scalar(eng, f"SELECT COUNT(*) - COUNT(DISTINCT {qfn(col)}) FROM {qtfn(tbl)}")
                                elif rule_type == "min_value":
                                    fail_count = _scalar(eng,
                                        f"SELECT COUNT(*) FROM {qtfn(tbl)} WHERE {qfn(col)} IS NOT NULL AND CAST({qfn(col)} AS FLOAT) < {float(constraint)}")
                                elif rule_type == "max_value":
                                    fail_count = _scalar(eng,
                                        f"SELECT COUNT(*) FROM {qtfn(tbl)} WHERE {qfn(col)} IS NOT NULL AND CAST({qfn(col)} AS FLOAT) > {float(constraint)}")
                                elif rule_type == "regex":
                                    # Regex pushdown is DB-specific; deferred to row-level comparison
                                    log(f"  Regex rule on '{col}' skipped — push-down regex requires row-level comparison (future feature).")
                                    continue
                                else:
                                    log(f"  Unknown rule type '{rule_type}' on '{col}'. Skipping.")
                                    continue
                            except Exception as e:
                                log(f"  Rule '{rule_type}' on '{col}' ({side_name}) failed: {e}")
                                continue

                            is_anomaly = fail_count > 0
                            if is_anomaly:
                                anomalies.append(
                                    f"{side_name} column '{col}' failed '{rule_type}' (threshold: {constraint}). {fail_count:,} rows failed."
                                )
                                total_failed_rows += fail_count
                                if len(mismatch_samples) < 10:
                                    mismatch_samples.append({
                                        "key": f"{side_name}:{col}", "column": col,
                                        "source_value": str(fail_count) if side_name == "Source" else "N/A",
                                        "target_value": str(fail_count) if side_name == "Target" else "N/A",
                                        "type": f"Rule: {rule_type} ({constraint}) [{side_name}]",
                                    })

                            add_result(
                                metric_name=f"{side_name.lower()}_col_{col}_{rule_type}",
                                source_value=f"{fail_count} failures" if side_name == "Source" else "N/A",
                                target_value=f"{fail_count} failures" if side_name == "Target" else "N/A",
                                is_anomaly=is_anomaly,
                            )

        # ------------------------------------------------------------------ #
        # Finalize job status                                                  #
        # ------------------------------------------------------------------ #
        job.mismatch_samples = mismatch_samples[:10]

        has_anomalies = bool(anomalies)
        if has_anomalies:
            job.status = "failed"
            log("ETL Validation finished: FAILED with anomalies.")
        else:
            job.status = "passed"
            log("ETL Validation finished: PASSED.")

            child_pipelines = db.query(models.Pipeline).filter(models.Pipeline.parent_pipeline_id == pipeline.id).all()
            for child in child_pipelines:
                log(f"Triggering downstream pipeline '{child.name}' (ID: {child.id})...")
                child_job = models.ValidationJob(pipeline_id=child.id, tenant_id=tenant_id, status="pending")
                db.add(child_job)
                db.commit()
                db.refresh(child_job)
                import threading
                from app.database.session import SessionLocal
                def run_child(c_id):
                    cdb = SessionLocal()
                    try:
                        execute_validation_job(c_id, cdb)
                    except Exception as e:
                        print(f"Error running downstream job {c_id}: {e}")
                    finally:
                        cdb.close()
                threading.Thread(target=run_child, args=(child_job.id,), daemon=True).start()

        # AI Root Cause Analysis on failure
        if has_anomalies:
            log("Anomalies detected. Requesting AI Root Cause Analysis...")
            error_logs = "\n".join(logs)
            pipeline_context = (
                f"Pipeline Name: {pipeline.name}\n"
                f"Source Table: {pipeline.source_table} ({source_conn.db_type})\n"
                f"Target Table: {pipeline.target_table} ({target_conn.db_type})\n"
                f"Key Columns: {key_cols}\n"
                f"Compare Columns: {compare_cols}\n"
                f"Detected Anomalies:\n" + "\n".join(f"- {a}" for a in anomalies)
            )
            ai_analysis = None
            try:
                crew = ETLAgentCrew()
                ai_analysis = crew.analyze_root_cause(error_logs=error_logs, pipeline_context=pipeline_context)
            except Exception as ai_err:
                log(f"CrewAI execution failed: {ai_err}. Generating fallback diagnostic.")
                ai_analysis = _build_fallback_analysis(anomalies, logs, pipeline)

            job.ai_root_cause_analysis = ai_analysis
            db.add(models.AIInsight(
                job_id=job_id, tenant_id=tenant_id,
                insight_type="root_cause",
                description=ai_analysis,
                recommended_action="Review downstream aggregations, schema mappings, and retry ETL run.",
            ))
            log("AI Root Cause Analysis saved.")

    except Exception as job_err:
        log(f"Fatal error during validation job: {job_err}")
        job.status = "failed"
        job.ai_root_cause_analysis = f"Execution crashed: {str(job_err)}"

    finally:
        job.completed_at = datetime.utcnow()
        db.commit()
        log("Validation execution terminated.")

        if job.status == "failed":
            mismatch_percent = 100.0
            if src_count > 0:
                mismatch_percent = (total_failed_rows / src_count) * 100.0

            if mismatch_percent <= pipeline.alert_threshold_percent:
                log(f"Alert suppressed: discrepancy {mismatch_percent:.2f}% <= threshold {pipeline.alert_threshold_percent:.2f}%.")
            else:
                from app.services.alert_service import AlertService
                try:
                    AlertService.dispatch_failure_alert(job.id, db)
                except Exception as e:
                    print(f"Alert dispatch failed: {e}")


# ---------------------------------------------------------------------------
# Pandas-based checks (file / API sources only)
# ---------------------------------------------------------------------------

def _run_pandas_checks(
    job_id, tenant_id, pipeline, db,
    df_source, df_target, key_cols, compare_cols,
    anomalies, mismatch_samples, log, add_result,
):
    src_cols = set(df_source.columns)
    tgt_cols = set(df_target.columns)

    # Check A: Schema
    add_result(metric_name="schema_columns_count", source_value=str(len(src_cols)),
               target_value=str(len(tgt_cols)), is_anomaly=False)
    missing_keys_src = [c for c in key_cols if c not in src_cols]
    missing_keys_tgt = [c for c in key_cols if c not in tgt_cols]
    if missing_keys_src or missing_keys_tgt:
        anomalies.append(f"Missing key columns. Source missing: {missing_keys_src}, Target missing: {missing_keys_tgt}")
        add_result(metric_name="missing_key_columns", source_value=str(missing_keys_src),
                   target_value=str(missing_keys_tgt), is_anomaly=True)

    # Check B: Row count
    diff = abs(len(df_source) - len(df_target))
    count_anomaly = diff > 0
    if count_anomaly:
        anomalies.append(f"Row count mismatch! Source: {len(df_source)}, Target: {len(df_target)} (Difference: {diff})")
    add_result(metric_name="row_count", source_value=str(len(df_source)),
               target_value=str(len(df_target)), is_anomaly=count_anomaly)

    # Check C: Null & duplicate checks on key columns
    if key_cols:
        for col in key_cols:
            for side, df, cols in [("source", df_source, src_cols), ("target", df_target, tgt_cols)]:
                if col not in cols:
                    continue
                nulls = int(df[col].isnull().sum())
                dupes = int(df[col].duplicated().sum())
                if nulls > 0 or dupes > 0:
                    anomalies.append(f"{side.title()} Key Column '{col}' has {nulls} nulls and {dupes} duplicates.")
                    if nulls > 0 and len(mismatch_samples) < 10:
                        mismatch_samples.append({
                            "key": "NULL", "column": col,
                            "source_value": str(nulls) if side == "source" else "N/A",
                            "target_value": str(nulls) if side == "target" else "N/A",
                            "type": f"Null Key ({side.title()})",
                        })
                    if dupes > 0 and len(mismatch_samples) < 10:
                        dupe_rows = df[df[col].duplicated(keep=False)].head(3)
                        for _, row in dupe_rows.iterrows():
                            mismatch_samples.append({
                                "key": str(row[col]), "column": col,
                                "source_value": "Duplicate" if side == "source" else "N/A",
                                "target_value": "Duplicate" if side == "target" else "N/A",
                                "type": f"Duplicate Key ({side.title()})",
                            })
                add_result(metric_name=f"{side}_key_{col}_nulls",
                           source_value=str(nulls) if side == "source" else "0",
                           target_value=str(nulls) if side == "target" else "0",
                           is_anomaly=nulls > 0)
                add_result(metric_name=f"{side}_key_{col}_duplicates",
                           source_value=str(dupes) if side == "source" else "0",
                           target_value=str(dupes) if side == "target" else "0",
                           is_anomaly=dupes > 0)

    # Check D: Value reconciliation (pandas merge — only viable on small file/API data)
    if key_cols and compare_cols:
        try:
            merged = pd.merge(df_source, df_target, on=key_cols, suffixes=("_src", "_tgt"),
                              how="outer", indicator=True)
            missing_in_tgt = merged[merged["_merge"] == "left_only"]
            missing_in_src = merged[merged["_merge"] == "right_only"]

            if len(missing_in_tgt) > 0:
                anomalies.append(f"Found {len(missing_in_tgt)} rows in Source missing from Target.")
                add_result(metric_name="missing_in_target_row_count",
                           source_value=str(len(missing_in_tgt)), target_value="0", is_anomaly=True)
                for _, row in missing_in_tgt.head(10).iterrows():
                    key_val = str(row[key_cols[0]])
                    if len(mismatch_samples) < 10:
                        mismatch_samples.append({"key": key_val, "column": "Row Ingestion",
                                                 "source_value": "Present", "target_value": "Missing",
                                                 "type": "Orphan In Source"})

            if len(missing_in_src) > 0:
                anomalies.append(f"Found {len(missing_in_src)} orphan rows in Target not present in Source.")
                add_result(metric_name="orphan_in_target_row_count",
                           source_value="0", target_value=str(len(missing_in_src)), is_anomaly=True)
                for _, row in missing_in_src.head(10).iterrows():
                    key_val = str(row[key_cols[0]])
                    if len(mismatch_samples) < 10:
                        mismatch_samples.append({"key": key_val, "column": "Row Ingestion",
                                                 "source_value": "Missing", "target_value": "Present",
                                                 "type": "Orphan In Target"})

            matching = merged[merged["_merge"] == "both"]
            for item in compare_cols:
                src_col = item if isinstance(item, str) else item.get("source")
                tgt_col = item if isinstance(item, str) else item.get("target")
                actual_src = f"{src_col}_src" if f"{src_col}_src" in matching.columns else (src_col if src_col in matching.columns else None)
                actual_tgt = f"{tgt_col}_tgt" if f"{tgt_col}_tgt" in matching.columns else (tgt_col if tgt_col in matching.columns else None)
                if not actual_src or not actual_tgt:
                    continue
                not_equal = matching[actual_src] != matching[actual_tgt]
                both_null = matching[actual_src].isna() & matching[actual_tgt].isna()
                mismatches = matching[not_equal & ~both_null]
                cnt = len(mismatches)
                is_anomaly = cnt > 0
                if is_anomaly:
                    anomalies.append(f"Value mismatch on {src_col}→{tgt_col}: {cnt} discrepancies.")
                    for _, row in mismatches.head(10).iterrows():
                        key_val = str(row[key_cols[0]])
                        if len(mismatch_samples) < 10:
                            mismatch_samples.append({
                                "key": key_val, "column": src_col,
                                "source_value": str(row[actual_src]),
                                "target_value": str(row[actual_tgt]),
                                "type": "Value Mismatch",
                            })
                add_result(metric_name=f"mismatch_{src_col}_vs_{tgt_col}",
                           source_value="Matches",
                           target_value=f"{cnt} mismatches" if is_anomaly else "Matches",
                           is_anomaly=is_anomaly)
        except Exception as e:
            log(f"Pandas merge error: {e}")

    # Check E: Quality rules (pandas)
    rules = pipeline.validation_rules or []
    for rule in rules:
        col        = rule.get("column")
        rule_type  = rule.get("rule")
        constraint = rule.get("value")
        target     = rule.get("target", "Source")

        sides = []
        if target in ["Source", "Both"]:
            sides.append(("Source", df_source))
        if target in ["Target", "Both"]:
            sides.append(("Target", df_target))

        for side_name, df in sides:
            if col not in df.columns:
                continue
            failed_rows = pd.DataFrame()
            if rule_type == "not_null":
                failed_rows = df[df[col].isnull()]
            elif rule_type == "unique":
                failed_rows = df[df[col].duplicated(keep=False)]
            elif rule_type == "min_value":
                num = pd.to_numeric(df[col], errors="coerce")
                failed_rows = df[num.notnull() & (num < float(constraint))]
            elif rule_type == "max_value":
                num = pd.to_numeric(df[col], errors="coerce")
                failed_rows = df[num.notnull() & (num > float(constraint))]
            elif rule_type == "regex":
                failed_rows = df[~df[col].astype(str).str.match(str(constraint), na=False)]

            cnt = len(failed_rows)
            if cnt > 0:
                anomalies.append(
                    f"{side_name} column '{col}' failed '{rule_type}' (threshold: {constraint}). {cnt} rows failed."
                )
                for _, row in failed_rows.head(10).iterrows():
                    key_val = str(row[key_cols[0]]) if key_cols else str(row.name)
                    if len(mismatch_samples) < 10:
                        mismatch_samples.append({
                            "key": key_val, "column": col,
                            "source_value": str(row[col]) if side_name == "Source" else "N/A",
                            "target_value": str(row[col]) if side_name == "Target" else "N/A",
                            "type": f"Rule: {rule_type} ({constraint}) [{side_name}]",
                        })
            res = add_result(
                metric_name=f"{side_name.lower()}_col_{col}_{rule_type}",
                source_value=f"{cnt} failures" if side_name == "Source" else "N/A",
                target_value=f"{cnt} failures" if side_name == "Target" else "N/A",
                is_anomaly=cnt > 0,
            )


# ---------------------------------------------------------------------------
# Fallback AI diagnostic (when CrewAI / Ollama is unavailable)
# ---------------------------------------------------------------------------

def _build_fallback_analysis(anomalies: list, logs: list, pipeline) -> str:
    lines = [
        "### AI Root Cause Diagnosis",
        "Automated review of ETL execution logs and data discrepancies.",
        "",
    ]

    mismatch_details = [l for l in logs if "mismatch" in l.lower() or "sum=" in l.lower()]
    if mismatch_details:
        lines += [
            "### Detected Aggregate Mismatches",
            "",
        ] + [f"- {m}" for m in mismatch_details] + [""]

    missing_count  = sum(1 for a in anomalies if "missing from Target" in a or "Row count mismatch" in a)
    mismatch_count = sum(1 for a in anomalies if "mismatch" in a.lower())

    if missing_count:
        lines += [
            "#### 1. Orphan Rows / Dropped Inserts",
            "Rows exist in Source but are entirely absent from Destination.",
            "- **Probable Cause:** Inner join filter or silent write timeout in the downstream pipeline.",
            "- **Recommendation:** Inspect insert logic and check the dead-letter queue.",
        ]
    if mismatch_count:
        lines += [
            "#### 2. Aggregate / Value Inconsistencies",
            "Compared column aggregates (SUM, COUNT, MIN, MAX) do not match between Source and Destination.",
            "- **Probable Cause:** Incorrect aggregation logic, rounding differences, or timezone misalignment.",
            "- **Recommendation:** Review Spark/SQL aggregate expressions and decimal precision settings.",
        ]

    lines += [
        "",
        "#### Remediation Action Plan",
        f"1. Run `SELECT * FROM {pipeline.source_table} EXCEPT SELECT * FROM {pipeline.target_table}` on same-DB to pinpoint exact rows.",
        "2. Validate upstream pipeline scheduling — ensure Bronze layer completes before Gold aggregations.",
        "3. Check partition settings to prevent parallel write collisions.",
    ]
    return "\n".join(lines)
