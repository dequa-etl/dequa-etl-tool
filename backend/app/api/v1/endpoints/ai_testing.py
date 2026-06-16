"""
Phase 10 — AI-Powered Data Testing endpoints.

AT1  POST /ai-testing/profile              — statistical table profile
AT2  POST /ai-testing/suggest-rules        — profile → suggested validation rules
AT2  POST /ai-testing/apply-rules          — merge accepted rules into a pipeline
AT3  POST /ai-testing/nl-rule              — natural language → one validation rule
AT4  POST /ai-testing/dbt-tests            — profile → dbt schema.yml tests
AT5  POST /ai-testing/draft-contract       — profile → SLA contract YAML
AT7  POST /ai-testing/drift                — PSI/KS distribution drift source vs target
AT9  POST /ai-testing/analyze-mismatches   — cluster job mismatches + format-rule fixes
AT10 (included in analyze-mismatches)      — false-positive scoring vs acknowledged history
AT11 POST /ai-testing/synthetic-data       — edge-case rows as JSON/CSV/INSERTs
AT12 GET  /ai-testing/freshness-forecast/{pipeline_id} — breach prediction
"""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_tenant_access
from app.database import models
from app.database.session import get_db
from app.services import data_profiler, mismatch_advisor, test_advisor
from app.services.anomaly_detection import AnomalyDetector

router = APIRouter()


def _get_connection(db: Session, connection_id: int, current_user) -> models.DataConnection:
    conn = db.query(models.DataConnection).filter(models.DataConnection.id == connection_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    require_tenant_access(conn.tenant_id, current_user)
    return conn


def _get_pipeline(db: Session, pipeline_id: int, current_user) -> models.Pipeline:
    pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    require_tenant_access(pipeline.tenant_id, current_user)
    return pipeline


# --------------------------------------------------------------------------- #
# AT1: Profile                                                                 #
# --------------------------------------------------------------------------- #

class ProfileRequest(BaseModel):
    connection_id: int
    table_name: str
    sample_limit: int = 5000


@router.post("/profile")
def profile_table(req: ProfileRequest, db: Session = Depends(get_db),
                  current_user=Depends(get_current_user)):
    conn = _get_connection(db, req.connection_id, current_user)
    try:
        profile = data_profiler.profile_table(conn, req.table_name, min(req.sample_limit, 50000))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Profiling failed: {e}")
    return {"status": "success", "profile": profile}


# --------------------------------------------------------------------------- #
# AT2: Suggest + apply rules                                                   #
# --------------------------------------------------------------------------- #

class SuggestRulesRequest(BaseModel):
    connection_id: int
    table_name: str
    provider: Optional[str] = "ollama"
    target_side: str = "Source"
    sample_limit: int = 5000


@router.post("/suggest-rules")
def suggest_rules(req: SuggestRulesRequest, db: Session = Depends(get_db),
                  current_user=Depends(get_current_user)):
    conn = _get_connection(db, req.connection_id, current_user)
    try:
        profile = data_profiler.profile_table(conn, req.table_name, min(req.sample_limit, 50000))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Profiling failed: {e}")

    result = test_advisor.suggest_rules_ai(profile, req.provider, req.target_side)

    from app.api.v1.endpoints.ai import calculate_token_usage
    usage = calculate_token_usage(str(profile), str(result["rules"]), req.provider)
    return {
        "status": "success",
        "engine": result["engine"],
        "profile": profile,
        "rules": result["rules"],
        "token_usage": usage,
    }


class ApplyRulesRequest(BaseModel):
    pipeline_id: int
    rules: List[Dict[str, Any]]
    replace: bool = False


@router.post("/apply-rules")
def apply_rules(req: ApplyRulesRequest, db: Session = Depends(get_db),
                current_user=Depends(get_current_user)):
    pipeline = _get_pipeline(db, req.pipeline_id, current_user)

    # Strip advisory metadata; keep only fields the validation engine reads
    clean: List[Dict[str, Any]] = []
    for r in req.rules:
        if not isinstance(r, dict) or not r.get("rule"):
            continue
        keep = {k: r.get(k) for k in ("column", "rule", "value", "target", "name", "sql", "threshold", "description")
                if r.get(k) is not None}
        clean.append(keep)

    existing = list(pipeline.validation_rules or []) if not req.replace else []
    seen = {(r.get("column"), r.get("rule"), str(r.get("value"))) for r in existing}
    added = 0
    for r in clean:
        sig = (r.get("column"), r.get("rule"), str(r.get("value")))
        if sig not in seen:
            existing.append(r)
            seen.add(sig)
            added += 1

    pipeline.validation_rules = existing
    db.add(pipeline)
    db.commit()
    return {"status": "success", "pipeline_id": pipeline.id,
            "rules_added": added, "total_rules": len(existing)}


# --------------------------------------------------------------------------- #
# AT3: Natural language → rule                                                 #
# --------------------------------------------------------------------------- #

class NlRuleRequest(BaseModel):
    text: str
    columns: List[str] = []
    table_name: str = ""
    connection_id: Optional[int] = None
    provider: Optional[str] = "ollama"
    target_side: str = "Source"


@router.post("/nl-rule")
def compile_nl_rule(req: NlRuleRequest, db: Session = Depends(get_db),
                    current_user=Depends(get_current_user)):
    columns = req.columns
    if not columns and req.connection_id and req.table_name:
        conn = _get_connection(db, req.connection_id, current_user)
        try:
            profile = data_profiler.profile_table(conn, req.table_name, 100)
            columns = [c["name"] for c in profile["columns"]]
        except Exception:
            columns = []

    result = test_advisor.compile_nl_rule_ai(req.text, columns, req.table_name,
                                             req.provider, req.target_side)
    from app.api.v1.endpoints.ai import calculate_token_usage
    usage = calculate_token_usage(req.text, str(result["rule"]), req.provider)
    return {"status": "success", "engine": result["engine"],
            "rule": result["rule"], "token_usage": usage}


# --------------------------------------------------------------------------- #
# AT4 / AT5: dbt tests + SLA contract                                          #
# --------------------------------------------------------------------------- #

class GenerateFromTableRequest(BaseModel):
    connection_id: int
    table_name: str
    pipeline_id: Optional[int] = None
    apply_to_pipeline: bool = False
    sample_limit: int = 5000


@router.post("/dbt-tests")
def generate_dbt_tests(req: GenerateFromTableRequest, db: Session = Depends(get_db),
                       current_user=Depends(get_current_user)):
    conn = _get_connection(db, req.connection_id, current_user)
    try:
        profile = data_profiler.profile_table(conn, req.table_name, min(req.sample_limit, 50000))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Profiling failed: {e}")
    yaml_text = test_advisor.generate_dbt_tests(profile)
    return {"status": "success", "schema_yml": yaml_text, "profile_rows": profile.get("sampled_rows")}


@router.post("/draft-contract")
def draft_contract(req: GenerateFromTableRequest, db: Session = Depends(get_db),
                   current_user=Depends(get_current_user)):
    conn = _get_connection(db, req.connection_id, current_user)
    try:
        profile = data_profiler.profile_table(conn, req.table_name, min(req.sample_limit, 50000))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Profiling failed: {e}")

    pipeline_name = ""
    pipeline = None
    if req.pipeline_id:
        pipeline = _get_pipeline(db, req.pipeline_id, current_user)
        pipeline_name = pipeline.name

    contract = test_advisor.draft_contract_yaml(profile, pipeline_name)

    applied = False
    if req.apply_to_pipeline and pipeline:
        pipeline.contract_yaml = contract
        db.add(pipeline)
        db.commit()
        applied = True

    return {"status": "success", "contract_yaml": contract, "applied_to_pipeline": applied}


# --------------------------------------------------------------------------- #
# AT7: Distribution drift                                                      #
# --------------------------------------------------------------------------- #

class DriftRequest(BaseModel):
    source_connection_id: int
    source_table: str
    target_connection_id: int
    target_table: str
    columns: Optional[List[str]] = None
    sample_limit: int = 5000


@router.post("/drift")
def detect_drift(req: DriftRequest, db: Session = Depends(get_db),
                 current_user=Depends(get_current_user)):
    source_conn = _get_connection(db, req.source_connection_id, current_user)
    target_conn = _get_connection(db, req.target_connection_id, current_user)
    try:
        report = data_profiler.compute_drift(
            source_conn, req.source_table,
            target_conn, req.target_table,
            req.columns, min(req.sample_limit, 50000),
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Drift analysis failed: {e}")
    return {"status": "success", "drift": report}


# --------------------------------------------------------------------------- #
# AT9 + AT10: Mismatch clustering & false-positive scoring                     #
# --------------------------------------------------------------------------- #

class AnalyzeMismatchesRequest(BaseModel):
    job_id: int
    apply_format_patch: bool = False


@router.post("/analyze-mismatches")
def analyze_mismatches(req: AnalyzeMismatchesRequest, db: Session = Depends(get_db),
                       current_user=Depends(get_current_user)):
    job = db.query(models.ValidationJob).filter(models.ValidationJob.id == req.job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Validation Job not found")
    require_tenant_access(job.tenant_id, current_user)

    samples = job.mismatch_samples or []
    analysis = mismatch_advisor.analyze_mismatch_samples(samples)
    fp_scores = mismatch_advisor.score_known_anomalies(db, job.pipeline_id, samples)

    patched = False
    if req.apply_format_patch and analysis.get("format_config_patch"):
        pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == job.pipeline_id).first()
        if pipeline:
            require_tenant_access(pipeline.tenant_id, current_user)
            existing = pipeline.format_config or {}
            cols = dict(existing.get("columns") or {})
            for col, rules in analysis["format_config_patch"]["columns"].items():
                merged = dict(cols.get(col) or {})
                merged.update(rules)
                cols[col] = merged
            pipeline.format_config = {**existing, "columns": cols}
            db.add(pipeline)
            db.commit()
            patched = True

    return {
        "status": "success",
        "job_id": job.id,
        "pipeline_id": job.pipeline_id,
        "analysis": analysis,
        "false_positive_scores": fp_scores,
        "format_patch_applied": patched,
    }


# --------------------------------------------------------------------------- #
# AT11: Synthetic edge-case data                                               #
# --------------------------------------------------------------------------- #

class SyntheticDataRequest(BaseModel):
    connection_id: int
    table_name: str
    row_count: int = 25
    seed: Optional[int] = 42


@router.post("/synthetic-data")
def generate_synthetic_data(req: SyntheticDataRequest, db: Session = Depends(get_db),
                            current_user=Depends(get_current_user)):
    conn = _get_connection(db, req.connection_id, current_user)
    try:
        profile = data_profiler.profile_table(conn, req.table_name, 1000)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Profiling failed: {e}")
    result = test_advisor.generate_synthetic_rows(profile, min(max(req.row_count, 1), 500), req.seed)
    return {"status": "success", **result}


# --------------------------------------------------------------------------- #
# AT12: Freshness forecast                                                     #
# --------------------------------------------------------------------------- #

@router.get("/freshness-forecast/{pipeline_id}")
def freshness_forecast(pipeline_id: int, db: Session = Depends(get_db),
                       current_user=Depends(get_current_user)):
    pipeline = _get_pipeline(db, pipeline_id, current_user)
    forecast = AnomalyDetector.forecast_freshness(db, pipeline.id)
    forecast["pipeline_name"] = pipeline.name
    return {"status": "success", "forecast": forecast}


@router.get("/freshness-forecast")
def freshness_forecast_all(tenant_id: int, db: Session = Depends(get_db),
                           current_user=Depends(get_current_user)):
    """Fleet view: forecast for every active pipeline in the tenant."""
    require_tenant_access(tenant_id, current_user)
    pipelines = db.query(models.Pipeline).filter(
        models.Pipeline.tenant_id == tenant_id,
        models.Pipeline.is_deleted == False,  # noqa: E712
    ).all()
    forecasts = []
    for p in pipelines:
        f = AnomalyDetector.forecast_freshness(db, p.id)
        f["pipeline_name"] = p.name
        forecasts.append(f)
    return {"status": "success", "forecasts": forecasts}


# ── P11-5: Validation Coverage Score ──────────────────────────────────────

@router.get("/coverage/{pipeline_id}")
def get_coverage_score(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """P11-5: Score a pipeline's validation rule coverage across 6 check categories."""
    pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    require_tenant_access(pipeline.tenant_id, current_user)

    from app.services.coverage_scorer import score_pipeline_coverage
    report = score_pipeline_coverage(
        pipeline_id=pipeline.id,
        pipeline_name=pipeline.name,
        validation_rules=pipeline.validation_rules,
    )
    return {"status": "success", "coverage": report}


# ── P11-6: SQL Optimization Advisor ───────────────────────────────────────

class SqlAdvisorRequest(BaseModel):
    sql: str
    provider: str = "ollama"


@router.post("/optimize-sql")
def optimize_sql(
    req: SqlAdvisorRequest,
    _auth=Depends(get_current_user),
):
    """P11-6: Detect SQL performance anti-patterns and suggest an optimized rewrite."""
    from app.services.sql_advisor import analyze_sql
    result = analyze_sql(sql=req.sql, provider=req.provider)
    return {"status": "success", **result}


# ── P11-2: Documentation Copilot (RAG) ────────────────────────────────────

class RagQueryRequest(BaseModel):
    question: str
    top_k: int = 3
    provider: str = "ollama"


@router.post("/rag-query")
def rag_query(
    req: RagQueryRequest,
    _auth=Depends(get_current_user),
):
    """P11-2: Answer a question about Aegis using retrieval-augmented generation."""
    from app.services.rag_service import query as rag_search
    result = rag_search(question=req.question, top_k=req.top_k, provider=req.provider)
    return {"status": "success", **result}
