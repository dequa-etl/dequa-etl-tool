"""
Customer Success & Account Telemetry Endpoints (DEQ-506)

Provides comprehensive customer health score analytics, churn risk detection,
conversion probability estimation, and intervention management for enterprise design partners.
"""

from fastapi import APIRouter, Depends, HTTPException, Query, Header
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta

from app.database import models
from app.database.session import get_db
from app.services.customer_health_service import CustomerHealthService

router = APIRouter()


def get_tenant_context(x_tenant_id: Optional[str] = Header(None, alias="X-Tenant-ID")) -> int:
    try:
        return int(x_tenant_id) if x_tenant_id else 1
    except Exception:
        return 1


# -----------------------------------------------------------------------------
# Pydantic Schemas
# -----------------------------------------------------------------------------
class ComponentScores(BaseModel):
    login: float
    pipeline: float
    validation: float
    ai: float
    incident: float
    contract: float
    engagement: float


class TelemetryMetrics(BaseModel):
    active_users: int
    pipelines: int
    validations: int
    ai_interactions: int
    incidents: int
    contracts: int
    days_since_login: int
    trend_pct: float


class AccountHealthResponse(BaseModel):
    id: int
    name: str
    industry: str
    cloud_platform: str
    team_size: int
    primary_contact_email: str
    pilot_status: str
    activation_pct: int
    nps_score: Optional[int]
    health_score: float
    health_status: str  # HEALTHY, ATTENTION, AT_RISK
    scores: ComponentScores
    churn_risk_level: str  # LOW, MEDIUM, HIGH
    churn_risk_factors: List[str]
    conversion_probability_pct: int
    expansion_potential: str  # LOW, MEDIUM, HIGH, VERY_HIGH
    estimated_expansion_arr: int
    recommended_intervention: str
    metrics: TelemetryMetrics
    last_calculated_at: datetime


class CustomerSuccessOverview(BaseModel):
    total_accounts: int
    healthy_count: int
    attention_count: int
    at_risk_count: int
    avg_health_score: float
    avg_nps: float
    avg_conversion_probability: int
    total_expansion_pipeline_arr: int
    top_risk_factors: List[Dict[str, Any]]
    urgent_interventions: List[Dict[str, Any]]


class InterventionCreate(BaseModel):
    intervention_type: str = Field(..., description="CTO_OUTREACH, ARCHITECTURE_PAIRING, CONTRACT_WORKSHOP, TRUST_REVIEW")
    severity: str = Field("P2", description="P1 (Urgent), P2 (Standard), P3 (Informational)")
    notes: Optional[str] = Field(None, description="Action taken or scheduled meeting details")
    assigned_owner: Optional[str] = Field("CTO Office", description="Owner responsible for execution")


class InterventionResponse(BaseModel):
    id: int
    pilot_customer_id: int
    intervention_type: str
    severity: str
    status: str
    notes: Optional[str]
    assigned_owner: str
    logged_at: datetime


# -----------------------------------------------------------------------------
# Endpoints
# -----------------------------------------------------------------------------

@router.get("/overview", response_model=CustomerSuccessOverview)
def get_customer_success_overview(
    tenant_id: int = Depends(get_tenant_context),
    db: Session = Depends(get_db)
):
    """
    Returns high-level Customer Success KPIs across all pilot accounts in the tenant.
    """
    # 1. Fetch pilots
    pilots = db.query(models.PilotCustomer).filter(
        models.PilotCustomer.tenant_id == tenant_id
    ).all()

    if not pilots:
        # Seed automatically if empty
        _seed_realistic_cohort_telemetry(db, tenant_id)
        pilots = db.query(models.PilotCustomer).filter(
            models.PilotCustomer.tenant_id == tenant_id
        ).all()

    total_accounts = len(pilots)
    healthy_count = 0
    attention_count = 0
    at_risk_count = 0
    total_health = 0.0
    nps_scores = []
    total_conv = 0
    total_arr = 0
    all_risk_counts: Dict[str, int] = {}
    urgent_interventions = []

    for p in pilots:
        telemetry = db.query(models.CustomerHealthTelemetry).filter(
            models.CustomerHealthTelemetry.pilot_customer_id == p.id
        ).first()

        if not telemetry:
            telemetry = CustomerHealthService.compute_and_save_health(db, p)

        total_health += telemetry.health_score
        total_conv += telemetry.conversion_probability_pct
        total_arr += telemetry.estimated_expansion_arr

        if telemetry.health_status == "HEALTHY":
            healthy_count += 1
        elif telemetry.health_status == "ATTENTION":
            attention_count += 1
        else:
            at_risk_count += 1

        if p.nps_score is not None:
            nps_scores.append(p.nps_score)

        for factor in (telemetry.churn_risk_factors or []):
            all_risk_counts[factor] = all_risk_counts.get(factor, 0) + 1

        if telemetry.health_status in ["AT_RISK", "ATTENTION"]:
            urgent_interventions.append({
                "account_id": p.id,
                "account_name": p.name,
                "health_score": telemetry.health_score,
                "health_status": telemetry.health_status,
                "risk_level": telemetry.churn_risk_level,
                "recommendation": telemetry.recommended_intervention,
                "primary_contact": p.primary_contact_email
            })

    # Sort top risk factors
    sorted_risks = [
        {"factor": k, "count": v}
        for k, v in sorted(all_risk_counts.items(), key=lambda item: item[1], reverse=True)[:5]
    ]

    avg_health = round(total_health / total_accounts, 1) if total_accounts > 0 else 0.0
    avg_nps = round(sum(nps_scores) / len(nps_scores), 1) if nps_scores else 0.0
    avg_conv = int(round(total_conv / total_accounts)) if total_accounts > 0 else 0

    return CustomerSuccessOverview(
        total_accounts=total_accounts,
        healthy_count=healthy_count,
        attention_count=attention_count,
        at_risk_count=at_risk_count,
        avg_health_score=avg_health,
        avg_nps=avg_nps,
        avg_conversion_probability=avg_conv,
        total_expansion_pipeline_arr=total_arr,
        top_risk_factors=sorted_risks,
        urgent_interventions=urgent_interventions
    )


@router.get("/accounts", response_model=List[AccountHealthResponse])
def list_accounts_health(
    status: Optional[str] = Query("all", description="all, HEALTHY, ATTENTION, AT_RISK"),
    search: Optional[str] = Query(None, description="Search company or contact email"),
    tenant_id: int = Depends(get_tenant_context),
    db: Session = Depends(get_db)
):
    """
    List all design partner accounts with comprehensive 7-factor health scores and telemetry.
    """
    query = db.query(models.PilotCustomer).filter(
        models.PilotCustomer.tenant_id == tenant_id
    )

    if search:
        s = f"%{search}%"
        query = query.filter(
            (models.PilotCustomer.name.ilike(s)) |
            (models.PilotCustomer.primary_contact_email.ilike(s))
        )

    pilots = query.all()
    if not pilots:
        _seed_realistic_cohort_telemetry(db, tenant_id)
        pilots = query.all()

    results: List[AccountHealthResponse] = []
    for p in pilots:
        telemetry = db.query(models.CustomerHealthTelemetry).filter(
            models.CustomerHealthTelemetry.pilot_customer_id == p.id
        ).first()

        if not telemetry:
            telemetry = CustomerHealthService.compute_and_save_health(db, p)

        if status != "all" and telemetry.health_status != status:
            continue

        item = AccountHealthResponse(
            id=p.id,
            name=p.name,
            industry=p.industry,
            cloud_platform=p.cloud_platform,
            team_size=p.team_size,
            primary_contact_email=p.primary_contact_email,
            pilot_status=p.status,
            activation_pct=p.activation_pct,
            nps_score=p.nps_score,
            health_score=telemetry.health_score,
            health_status=telemetry.health_status,
            scores=ComponentScores(
                login=telemetry.login_score,
                pipeline=telemetry.pipeline_score,
                validation=telemetry.validation_score,
                ai=telemetry.ai_score,
                incident=telemetry.incident_score,
                contract=telemetry.contract_score,
                engagement=telemetry.engagement_score
            ),
            churn_risk_level=telemetry.churn_risk_level,
            churn_risk_factors=telemetry.churn_risk_factors or [],
            conversion_probability_pct=telemetry.conversion_probability_pct,
            expansion_potential=telemetry.expansion_potential,
            estimated_expansion_arr=telemetry.estimated_expansion_arr,
            recommended_intervention=telemetry.recommended_intervention,
            metrics=TelemetryMetrics(
                active_users=telemetry.active_users_7d,
                pipelines=telemetry.pipelines_active,
                validations=telemetry.validations_7d,
                ai_interactions=telemetry.ai_interactions_7d,
                incidents=telemetry.incidents_resolved_7d,
                contracts=telemetry.contracts_active,
                days_since_login=telemetry.days_since_last_login,
                trend_pct=telemetry.usage_trend_pct
            ),
            last_calculated_at=telemetry.last_calculated_at
        )
        results.append(item)

    # Sort by health_score ascending so at-risk accounts appear first
    results.sort(key=lambda x: x.health_score)
    return results


@router.get("/accounts/{account_id}", response_model=AccountHealthResponse)
def get_account_health_detail(
    account_id: int,
    tenant_id: int = Depends(get_tenant_context),
    db: Session = Depends(get_db)
):
    """
    Get detailed telemetry and health breakdown for a single pilot customer.
    """
    p = db.query(models.PilotCustomer).filter(
        models.PilotCustomer.id == account_id,
        models.PilotCustomer.tenant_id == tenant_id
    ).first()

    if not p:
        raise HTTPException(status_code=404, detail="Pilot customer not found")

    telemetry = db.query(models.CustomerHealthTelemetry).filter(
        models.CustomerHealthTelemetry.pilot_customer_id == p.id
    ).first()

    if not telemetry:
        telemetry = CustomerHealthService.compute_and_save_health(db, p)

    return AccountHealthResponse(
        id=p.id,
        name=p.name,
        industry=p.industry,
        cloud_platform=p.cloud_platform,
        team_size=p.team_size,
        primary_contact_email=p.primary_contact_email,
        pilot_status=p.status,
        activation_pct=p.activation_pct,
        nps_score=p.nps_score,
        health_score=telemetry.health_score,
        health_status=telemetry.health_status,
        scores=ComponentScores(
            login=telemetry.login_score,
            pipeline=telemetry.pipeline_score,
            validation=telemetry.validation_score,
            ai=telemetry.ai_score,
            incident=telemetry.incident_score,
            contract=telemetry.contract_score,
            engagement=telemetry.engagement_score
        ),
        churn_risk_level=telemetry.churn_risk_level,
        churn_risk_factors=telemetry.churn_risk_factors or [],
        conversion_probability_pct=telemetry.conversion_probability_pct,
        expansion_potential=telemetry.expansion_potential,
        estimated_expansion_arr=telemetry.estimated_expansion_arr,
        recommended_intervention=telemetry.recommended_intervention,
        metrics=TelemetryMetrics(
            active_users=telemetry.active_users_7d,
            pipelines=telemetry.pipelines_active,
            validations=telemetry.validations_7d,
            ai_interactions=telemetry.ai_interactions_7d,
            incidents=telemetry.incidents_resolved_7d,
            contracts=telemetry.contracts_active,
            days_since_login=telemetry.days_since_last_login,
            trend_pct=telemetry.usage_trend_pct
        ),
        last_calculated_at=telemetry.last_calculated_at
    )


@router.post("/accounts/{account_id}/recalculate", response_model=AccountHealthResponse)
def recalculate_account_health(
    account_id: int,
    overrides: Optional[Dict[str, Any]] = None,
    tenant_id: int = Depends(get_tenant_context),
    db: Session = Depends(get_db)
):
    """
    Force recalculation of health score with optional telemetry overrides.
    """
    p = db.query(models.PilotCustomer).filter(
        models.PilotCustomer.id == account_id,
        models.PilotCustomer.tenant_id == tenant_id
    ).first()

    if not p:
        raise HTTPException(status_code=404, detail="Pilot customer not found")

    telemetry = CustomerHealthService.compute_and_save_health(db, p, overrides)
    return get_account_health_detail(account_id, tenant_id, db)


@router.post("/accounts/{account_id}/log-intervention", response_model=InterventionResponse)
def log_customer_intervention(
    account_id: int,
    payload: InterventionCreate,
    tenant_id: int = Depends(get_tenant_context),
    db: Session = Depends(get_db)
):
    """
    Logs an intervention outreach dispatched to an account.
    """
    p = db.query(models.PilotCustomer).filter(
        models.PilotCustomer.id == account_id,
        models.PilotCustomer.tenant_id == tenant_id
    ).first()

    if not p:
        raise HTTPException(status_code=404, detail="Pilot customer not found")

    entry = models.CustomerInterventionLog(
        pilot_customer_id=p.id,
        tenant_id=tenant_id,
        intervention_type=payload.intervention_type,
        severity=payload.severity,
        status="DISPATCHED",
        notes=payload.notes,
        assigned_owner=payload.assigned_owner,
        logged_at=datetime.now(timezone.utc)
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    return InterventionResponse(
        id=entry.id,
        pilot_customer_id=entry.pilot_customer_id,
        intervention_type=entry.intervention_type,
        severity=entry.severity,
        status=entry.status,
        notes=entry.notes,
        assigned_owner=entry.assigned_owner,
        logged_at=entry.logged_at
    )


@router.post("/seed-telemetry")
def seed_cohort_telemetry_endpoint(
    tenant_id: int = Depends(get_tenant_context),
    db: Session = Depends(get_db)
):
    """
    Seeds comprehensive real-world multi-scenario telemetry for the 5 design partners.
    """
    count = _seed_realistic_cohort_telemetry(db, tenant_id)
    return {"message": f"Seeded telemetry for {count} cohort accounts", "tenant_id": tenant_id}


# -----------------------------------------------------------------------------
# Internal Helpers
# -----------------------------------------------------------------------------
def _seed_realistic_cohort_telemetry(db: Session, tenant_id: int) -> int:
    """
    Generates realistic multi-tier telemetry for each canonical partner:
    - Aether FinTech: Green (Health 95, Low Risk, Very High Expansion)
    - BioPulse Health: Green (Health 92, Low Risk, High Expansion)
    - CloudScale SaaS: Green (Health 86, Low Risk, High Expansion)
    - OmniCart: Yellow (Health 68, Medium Risk, Usage drop flag)
    - Apex Data Advisory: Red/Attention (Health 48, High Risk, Stalled Onboarding)
    """
    now = datetime.now(timezone.utc)
    from app.api.v1.endpoints.pilots import seed_canonical_cohort
    seed_canonical_cohort(db, tenant_id)

    pilots = db.query(models.PilotCustomer).filter(
        models.PilotCustomer.tenant_id == tenant_id
    ).all()

    preset_telemetry = {
        "Aether FinTech Payments": {
            "days_since_last_login": 0,
            "pipelines_active": 38,
            "validations_7d": 482,
            "ai_interactions_7d": 45,
            "incidents_resolved_7d": 6,
            "critical_unresolved": False,
            "contracts_active": 12,
            "active_users_7d": 12,
            "usage_trend_pct": 24.5
        },
        "BioPulse Health Analytics": {
            "days_since_last_login": 0,
            "pipelines_active": 18,
            "validations_7d": 184,
            "ai_interactions_7d": 22,
            "incidents_resolved_7d": 3,
            "critical_unresolved": False,
            "contracts_active": 8,
            "active_users_7d": 11,
            "usage_trend_pct": 14.2
        },
        "CloudScale Infrastructure SaaS": {
            "days_since_last_login": 1,
            "pipelines_active": 14,
            "validations_7d": 96,
            "ai_interactions_7d": 16,
            "incidents_resolved_7d": 2,
            "critical_unresolved": False,
            "contracts_active": 4,
            "active_users_7d": 8,
            "usage_trend_pct": 8.0
        },
        "OmniCart Global Commerce": {
            "days_since_last_login": 4,
            "pipelines_active": 6,
            "validations_7d": 18,
            "ai_interactions_7d": 4,
            "incidents_resolved_7d": 1,
            "critical_unresolved": False,
            "contracts_active": 1,
            "active_users_7d": 6,
            "usage_trend_pct": -28.5  # Yellow flag!
        },
        "Apex Data Advisory Group": {
            "days_since_last_login": 12,  # Stalled!
            "pipelines_active": 1,
            "validations_7d": 0,          # Red flag!
            "ai_interactions_7d": 0,
            "incidents_resolved_7d": 0,
            "critical_unresolved": False,
            "contracts_active": 0,
            "active_users_7d": 2,
            "usage_trend_pct": -65.0
        }
    }

    count = 0
    for p in pilots:
        data = preset_telemetry.get(p.name, {})
        CustomerHealthService.compute_and_save_health(db, p, data)
        count += 1

    return count
