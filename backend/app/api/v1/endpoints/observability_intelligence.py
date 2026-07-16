from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api import deps
from app.database import models
from app.database.session import get_db
from app.services import observability_intelligence as service

router = APIRouter()

class ArchiveRulesRequest(BaseModel):
    pipeline_id: int
    columns: List[str]
    rule_types: List[str]

@router.get("/dashboard")
def get_dashboard_metrics(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    environment_id: int = Depends(deps.get_current_environment_id),
):
    """
    Returns aggregated fleet-wide metrics for the Observability Dashboard.
    Contains DQS, SRE metrics, Business Impact, AI Performance, and Predictions.
    """
    tenant_id = current_user.tenant_id
    try:
        dqs = service.calculate_fleet_dqs(db, tenant_id, environment_id)
        sre = service.calculate_sre_metrics(db, tenant_id, environment_id)
        impact = service.calculate_business_impact(db, tenant_id, environment_id)
        ai_perf = service.calculate_ai_performance(db, tenant_id, environment_id)
        predictions = service.get_predictions_and_forecasts(db, tenant_id, environment_id)

        return {
            "status": "success",
            "dqs": dqs,
            "sre": sre,
            "business_impact": impact,
            "ai_performance": ai_perf,
            "predictions": predictions
        }
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to calculate dashboard metrics: {str(e)}"
        )

@router.get("/pipelines/{pipeline_id}")
def get_pipeline_observability(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    Returns pipeline-specific DQS and observability metrics.
    """
    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.is_deleted == False
    ).first()
    if not pipeline:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pipeline not found"
        )
    deps.require_resource_tenant(pipeline.tenant_id, current_user)

    try:
        dqs = service.calculate_dqs_for_pipeline(db, pipeline)
        
        # Calculate row count zscore specific to this pipeline
        latest_job = db.query(models.ValidationJob).filter(
            models.ValidationJob.pipeline_id == pipeline.id,
            models.ValidationJob.status.in_(["passed", "failed"])
        ).order_by(models.ValidationJob.started_at.desc()).first()

        row_count_z = 0.0
        if latest_job:
            res = db.query(models.ValidationResult).filter(
                models.ValidationResult.job_id == latest_job.id,
                models.ValidationResult.metric_name == "row_count"
            ).first()
            if res and res.source_value:
                # Find past counts
                past = db.query(models.ValidationResult).join(
                    models.ValidationJob, models.ValidationResult.job_id == models.ValidationJob.id
                ).filter(
                    models.ValidationJob.pipeline_id == pipeline.id,
                    models.ValidationResult.metric_name == "row_count"
                ).order_by(models.ValidationJob.started_at.desc()).offset(1).limit(30).all()
                
                counts = [float(pst.source_value) for pst in past if pst.source_value]
                if len(counts) >= 3:
                    import math
                    curr = float(res.source_value)
                    mean = sum(counts) / len(counts)
                    std = math.sqrt(sum((x - mean) ** 2 for x in counts) / (len(counts) - 1))
                    row_count_z = abs(curr - mean) / std if std > 0 else 0.0

        return {
            "status": "success",
            "dqs": dqs,
            "row_count_z_score": round(row_count_z, 2)
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to calculate pipeline metrics: {str(e)}"
        )

@router.get("/rules")
def get_rule_effectiveness_metrics(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    environment_id: int = Depends(deps.get_current_environment_id),
):
    """
    Returns rules effectiveness scores and flaky pipelines.
    Used by AI Data Testing -> Rule Effectiveness.
    """
    tenant_id = current_user.tenant_id
    try:
        rules = service.calculate_rule_effectiveness(db, tenant_id, environment_id)
        flaky = service.get_flaky_pipelines(db, tenant_id, environment_id)
        ai_perf = service.calculate_ai_performance(db, tenant_id, environment_id)

        return {
            "status": "success",
            "rules": rules,
            "flaky_pipelines": flaky,
            "acceptance_rate": ai_perf["acceptance_rate"]
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve rule analytics: {str(e)}"
        )

@router.post("/rules/archive-dead")
def archive_dead_rules(
    req: ArchiveRulesRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    Bulk archives/deletes dead rules suggested for cleanup.
    """
    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == req.pipeline_id,
        models.Pipeline.is_deleted == False
    ).first()
    if not pipeline:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pipeline not found"
        )
    deps.require_resource_tenant(pipeline.tenant_id, current_user)

    existing = list(pipeline.validation_rules or [])
    filtered = []
    archived_count = 0

    for r in existing:
        col = r.get("column")
        rtype = r.get("rule")
        
        # Check if matched in request columns and rule types
        should_archive = False
        for c, t in zip(req.columns, req.rule_types):
            if col == c and rtype == t:
                should_archive = True
                break
        
        if should_archive:
            archived_count += 1
        else:
            filtered.append(r)

    pipeline.validation_rules = filtered
    db.add(pipeline)
    db.commit()

    return {
        "status": "success",
        "archived_count": archived_count,
        "total_rules": len(filtered)
    }

@router.get("/compliance")
def get_compliance_metrics(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
    environment_id: int = Depends(deps.get_current_environment_id),
):
    """
    Returns compliance PII tagging statistics.
    Used by Data Catalog.
    """
    tenant_id = current_user.tenant_id
    try:
        impact = service.calculate_business_impact(db, tenant_id, environment_id)
        return {
            "status": "success",
            "compliance_coverage_percent": impact["compliance_coverage_percent"]
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to calculate compliance: {str(e)}"
        )


@router.get("/pipelines/{pipeline_id}/performance")
def get_pipeline_performance(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """
    Returns latency analysis and performance profiling for a pipeline.
    """
    pipeline = db.query(models.Pipeline).filter(
        models.Pipeline.id == pipeline_id,
        models.Pipeline.is_deleted == False
    ).first()
    if not pipeline:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pipeline not found"
        )
    deps.require_resource_tenant(pipeline.tenant_id, current_user)

    try:
        return service.calculate_pipeline_performance(db, pipeline_id)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to calculate pipeline performance: {str(e)}"
        )

