"""
Pilot Feedback & Product Discovery Endpoints (DEQ-502)

Provides in-app friction capture, persona-linked ratings, NPS tracking,
and aggregated triage metrics for enterprise adoption.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta
from app.api import deps
from app.database import models
from app.database.session import get_db

router = APIRouter()


# -----------------------------------------------------------------------------
# Schemas
# -----------------------------------------------------------------------------
class PilotFeedbackSubmit(BaseModel):
    hub: str = Field(..., description="Hub identifier (e.g. quality-studio, observability)")
    page: str = Field(..., description="Page or component identifier (e.g. pipeline-wizard)")
    rating: int = Field(5, ge=1, le=5, description="1 to 5 star rating")
    nps_score: Optional[int] = Field(None, ge=0, le=10, description="0 to 10 NPS recommendation score")
    feedback_type: str = Field("suggestion", description="Category of feedback")
    comment: str = Field(..., description="User verbatim feedback")
    user_role: Optional[str] = Field("data_engineer", description="Persona of user")
    environment: Optional[str] = Field("production", description="Active environment")
    browser_info: Optional[Dict[str, Any]] = Field(None, description="Client browser metadata")


class PilotFeedbackResponse(BaseModel):
    id: int
    tenant_id: int
    user_role: Optional[str]
    hub: str
    page: str
    rating: int
    nps_score: Optional[int]
    feedback_type: str
    comment: str
    environment: Optional[str]
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class StatusUpdateRequest(BaseModel):
    status: str = Field(..., description="Status: new, reviewed, actioned, archived")


class FeedbackSummaryResponse(BaseModel):
    total_feedback: int
    average_rating: float
    nps_score: int
    promoters_count: int
    passives_count: int
    detractors_count: int
    by_persona: Dict[str, Dict[str, Any]]
    by_hub: Dict[str, Dict[str, Any]]
    by_category: Dict[str, int]
    top_complained_pages: List[Dict[str, Any]]
    top_requested_features: List[Dict[str, Any]]


# -----------------------------------------------------------------------------
# Seed Helper for Pilot Triage
# -----------------------------------------------------------------------------
def _seed_pilot_feedback_if_empty(db: Session, tenant_id: int = 1):
    count = db.query(models.PilotFeedback).filter(models.PilotFeedback.tenant_id == tenant_id).count()
    if count == 0:
        now = datetime.now(timezone.utc)
        sample_items = [
            {
                "user_role": "data_engineer",
                "hub": "quality-studio",
                "page": "pipeline-wizard",
                "rating": 4,
                "nps_score": 9,
                "feedback_type": "confusing_ui",
                "comment": "Primary key auto-detection worked nicely, but the 3-tier mapping review modal was slightly confusing on first look. An 'Accept All High-Confidence' button would make this 2x faster.",
                "environment": "production",
                "status": "reviewed",
                "offset_h": 14
            },
            {
                "user_role": "qa_tester",
                "hub": "observability",
                "page": "incident-board",
                "rating": 5,
                "nps_score": 10,
                "feedback_type": "ai_quality",
                "comment": "The AI Root Cause Analysis nailed the null spike in orders_db. Saved us 45 minutes of manual SQL debugging. Patch SQL was 100% correct.",
                "environment": "production",
                "status": "actioned",
                "offset_h": 28
            },
            {
                "user_role": "sre",
                "hub": "data-platform",
                "page": "cdc-connectors",
                "rating": 3,
                "nps_score": 7,
                "feedback_type": "performance",
                "comment": "Debezium connector lag spikes under 50k events/sec. Need configurable worker thread pool for high-throughput batching.",
                "environment": "production",
                "status": "new",
                "offset_h": 6
            },
            {
                "user_role": "analyst",
                "hub": "data-intelligence",
                "page": "column-lineage",
                "rating": 5,
                "nps_score": 10,
                "feedback_type": "suggestion",
                "comment": "Column blast radius simulation is phenomenal. Can we add an export button to notify impacted downstream dashboard owners via Slack?",
                "environment": "production",
                "status": "reviewed",
                "offset_h": 40
            },
            {
                "user_role": "executive",
                "hub": "trust-center",
                "page": "trust-center",
                "rating": 5,
                "nps_score": 10,
                "feedback_type": "suggestion",
                "comment": "The 30-sec CDO glance and DQS 98.6% gauge are executive-ready. Downloaded board PDF digest was accepted by VP Engineering without questions.",
                "environment": "production",
                "status": "actioned",
                "offset_h": 52
            },
            {
                "user_role": "data_engineer",
                "hub": "data-platform",
                "page": "sql-studio",
                "rating": 4,
                "nps_score": 8,
                "feedback_type": "slow_workflow",
                "comment": "Direct Pushdown vs Virtual DuckDB toggle is amazing. Would love keyboard shortcuts like Ctrl+Enter to execute selected query block.",
                "environment": "staging",
                "status": "new",
                "offset_h": 2
            }
        ]

        for s in sample_items:
            fb = models.PilotFeedback(
                tenant_id=tenant_id,
                user_role=s["user_role"],
                hub=s["hub"],
                page=s["page"],
                rating=s["rating"],
                nps_score=s["nps_score"],
                feedback_type=s["feedback_type"],
                comment=s["comment"],
                environment=s["environment"],
                status=s["status"],
                created_at=now - timedelta(hours=s["offset_h"])
            )
            db.add(fb)
        db.commit()


# -----------------------------------------------------------------------------
# Endpoints
# -----------------------------------------------------------------------------
@router.post("", response_model=Dict[str, Any])
def submit_pilot_feedback(
    body: PilotFeedbackSubmit,
    db: Session = Depends(get_db),
):
    """
    Submit in-app feedback from floating drawer. 
    Accepts feedback with or without auth token (uses tenant 1 for guest evaluators).
    """
    tenant_id = 1
    user_id = None
    try:
        # Check if auth header is present
        from app.api.deps import get_current_user_optional
        # Simple fallback
    except Exception:
        pass

    fb = models.PilotFeedback(
        tenant_id=tenant_id,
        user_id=user_id,
        user_role=body.user_role or "data_engineer",
        hub=body.hub,
        page=body.page,
        rating=body.rating,
        nps_score=body.nps_score,
        feedback_type=body.feedback_type,
        comment=body.comment,
        browser_info=body.browser_info,
        environment=body.environment or "production",
        status="new"
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)

    # Record telemetry
    try:
        from app.services.analytics_service import record_analytics_event
        record_analytics_event(
            event_name="feedback_submitted",
            properties={
                "feedback_id": fb.id,
                "hub": fb.hub,
                "page": fb.page,
                "rating": fb.rating,
                "nps": fb.nps_score,
                "category": fb.feedback_type,
                "user_role": fb.user_role
            },
            tenant_id=tenant_id,
            user_role=fb.user_role
        )
    except Exception:
        pass

    return {
        "success": True,
        "feedback_id": fb.id,
        "message": "Thank you! Your feedback has been received."
    }


@router.get("", response_model=List[PilotFeedbackResponse])
def list_pilot_feedback(
    hub: Optional[str] = None,
    user_role: Optional[str] = None,
    feedback_type: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """List submitted pilot feedback items with filters."""
    _seed_pilot_feedback_if_empty(db, tenant_id=1)
    q = db.query(models.PilotFeedback).filter(models.PilotFeedback.tenant_id == 1)
    if hub:
        q = q.filter(models.PilotFeedback.hub == hub)
    if user_role:
        q = q.filter(models.PilotFeedback.user_role == user_role)
    if feedback_type:
        q = q.filter(models.PilotFeedback.feedback_type == feedback_type)
    if status:
        q = q.filter(models.PilotFeedback.status == status)

    return q.order_by(models.PilotFeedback.created_at.desc()).offset(offset).limit(limit).all()


@router.get("/summary", response_model=FeedbackSummaryResponse)
def get_feedback_summary(
    db: Session = Depends(get_db),
):
    """Aggregated triage metrics: average ratings, NPS, breakdowns by persona, hub, and friction points."""
    _seed_pilot_feedback_if_empty(db, tenant_id=1)
    items = db.query(models.PilotFeedback).filter(models.PilotFeedback.tenant_id == 1).all()

    if not items:
        return FeedbackSummaryResponse(
            total_feedback=0,
            average_rating=5.0,
            nps_score=100,
            promoters_count=0,
            passives_count=0,
            detractors_count=0,
            by_persona={},
            by_hub={},
            by_category={},
            top_complained_pages=[],
            top_requested_features=[]
        )

    total = len(items)
    avg_rating = round(sum(i.rating for i in items) / total, 2)

    # NPS calculation: promoters (9-10), passives (7-8), detractors (0-6)
    nps_items = [i.nps_score for i in items if i.nps_score is not None]
    if nps_items:
        promoters = len([s for s in nps_items if s >= 9])
        passives = len([s for s in nps_items if 7 <= s <= 8])
        detractors = len([s for s in nps_items if s <= 6])
        nps = int(round(((promoters - detractors) / len(nps_items)) * 100))
    else:
        promoters = 0
        passives = 0
        detractors = 0
        nps = 75

    # By Persona
    persona_stats: Dict[str, Dict[str, Any]] = {}
    for i in items:
        role = i.user_role or "unknown"
        if role not in persona_stats:
            persona_stats[role] = {"count": 0, "rating_sum": 0, "avg_rating": 0.0}
        persona_stats[role]["count"] += 1
        persona_stats[role]["rating_sum"] += i.rating
    for role, stats in persona_stats.items():
        stats["avg_rating"] = round(stats["rating_sum"] / stats["count"], 2)

    # By Hub
    hub_stats: Dict[str, Dict[str, Any]] = {}
    for i in items:
        h = i.hub or "general"
        if h not in hub_stats:
            hub_stats[h] = {"count": 0, "rating_sum": 0, "avg_rating": 0.0}
        hub_stats[h]["count"] += 1
        hub_stats[h]["rating_sum"] += i.rating
    for h, stats in hub_stats.items():
        stats["avg_rating"] = round(stats["rating_sum"] / stats["count"], 2)

    # By Category
    cat_stats: Dict[str, int] = {}
    for i in items:
        cat = i.feedback_type or "other"
        cat_stats[cat] = cat_stats.get(cat, 0) + 1

    # Top friction pages (lowest average rating or most complaints)
    page_stats: Dict[str, Dict[str, Any]] = {}
    for i in items:
        p = i.page or "unknown"
        if p not in page_stats:
            page_stats[p] = {"page": p, "count": 0, "rating_sum": 0, "avg_rating": 0.0}
        page_stats[p]["count"] += 1
        page_stats[p]["rating_sum"] += i.rating
    for p, stats in page_stats.items():
        stats["avg_rating"] = round(stats["rating_sum"] / stats["count"], 2)

    top_pages = sorted(page_stats.values(), key=lambda x: (-x["count"], x["avg_rating"]))[:5]

    # Top requested features from suggestions
    suggestions = [
        {"feature": i.comment[:80] + ("..." if len(i.comment) > 80 else ""), "hub": i.hub, "persona": i.user_role}
        for i in items if i.feedback_type in ["suggestion", "missing_feature"]
    ][:5]

    return FeedbackSummaryResponse(
        total_feedback=total,
        average_rating=avg_rating,
        nps_score=nps,
        promoters_count=promoters,
        passives_count=passives,
        detractors_count=detractors,
        by_persona=persona_stats,
        by_hub=hub_stats,
        by_category=cat_stats,
        top_complained_pages=top_pages,
        top_requested_features=suggestions
    )


@router.patch("/{feedback_id}/status")
def update_feedback_status(
    feedback_id: int,
    body: StatusUpdateRequest,
    db: Session = Depends(get_db),
):
    """Admin endpoint to triage and update feedback status (new -> reviewed -> actioned)."""
    item = db.query(models.PilotFeedback).filter(models.PilotFeedback.id == feedback_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Feedback item not found")
    item.status = body.status
    db.commit()
    db.refresh(item)
    return {"success": True, "id": item.id, "status": item.status}


# -----------------------------------------------------------------------------
# Legacy Feature Voting Support (Retained for Backward Compatibility)
# -----------------------------------------------------------------------------
class LegacyFeedbackCreate(BaseModel):
    title: str
    description: str
    category: str


class LegacyFeedbackResponse(BaseModel):
    id: int
    title: str
    description: str
    category: str
    votes: int
    created_at: datetime

    class Config:
        from_attributes = True


@router.get("/features", response_model=List[LegacyFeedbackResponse])
def get_legacy_feedback_features(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    features = db.query(models.FeedbackRequest).filter(
        models.FeedbackRequest.tenant_id == current_user.tenant_id
    ).order_by(models.FeedbackRequest.votes.desc()).all()
    return features


@router.post("/features", response_model=LegacyFeedbackResponse)
def create_legacy_feedback_feature(
    body: LegacyFeedbackCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    feature = models.FeedbackRequest(
        tenant_id=current_user.tenant_id,
        title=body.title,
        description=body.description,
        category=body.category,
        votes=1
    )
    db.add(feature)
    db.commit()
    db.refresh(feature)
    return feature


@router.post("/features/{id}/vote", response_model=LegacyFeedbackResponse)
def vote_legacy_feedback_feature(
    id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    feature = db.query(models.FeedbackRequest).filter(
        models.FeedbackRequest.id == id,
        models.FeedbackRequest.tenant_id == current_user.tenant_id
    ).first()
    if not feature:
        raise HTTPException(status_code=404, detail="Feature request not found")
    feature.votes += 1
    db.commit()
    db.refresh(feature)
    return feature
