from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
from app.api import deps
from app.database import models
from app.database.session import get_db

router = APIRouter()

class FeedbackCreate(BaseModel):
    title: str
    description: str
    category: str

class FeedbackResponse(BaseModel):
    id: int
    title: str
    description: str
    category: str
    votes: int
    created_at: datetime

    class Config:
        from_attributes = True

def _seed_feedback_if_empty(db: Session, tenant_id: int):
    count = db.query(models.FeedbackRequest).filter(models.FeedbackRequest.tenant_id == tenant_id).count()
    if count == 0:
        seeded_items = [
            ("Google Sheets Connection", "Import local sheets, schedule schema validations, and check rows directly from Google Drive spreadsheets.", "connections", 28),
            ("Teams Alert Channel Integration", "Configure instant notifications, daily/weekly status summaries, and SLA breach reports inside Microsoft Teams webhooks.", "alerts", 19),
            ("Kubernetes Spark Executor Clustering", "Deploy validation scripts as isolated, auto-scaling spark-submit jobs inside corporate Kubernetes nodes.", "execution", 42),
            ("PII Auto-Masking in Logs", "Leverage AI metadata scanning to automatically detect and redact Social Security Numbers (SSN), emails, and credit card numbers inside execution logs.", "security", 35),
        ]
        for title, desc, cat, votes in seeded_items:
            db.add(models.FeedbackRequest(
                tenant_id=tenant_id,
                title=title,
                description=desc,
                category=cat,
                votes=votes
            ))
        db.commit()

@router.get("/features", response_model=List[FeedbackResponse])
def get_feedback_features(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    tenant_id = current_user.tenant_id
    _seed_feedback_if_empty(db, tenant_id)
    features = db.query(models.FeedbackRequest).filter(models.FeedbackRequest.tenant_id == tenant_id).order_by(models.FeedbackRequest.votes.desc()).all()
    return features

@router.post("/features", response_model=FeedbackResponse)
def create_feedback_feature(
    body: FeedbackCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    tenant_id = current_user.tenant_id
    feature = models.FeedbackRequest(
        tenant_id=tenant_id,
        title=body.title,
        description=body.description,
        category=body.category,
        votes=1
    )
    db.add(feature)
    db.commit()
    db.refresh(feature)
    return feature

@router.post("/features/{id}/vote", response_model=FeedbackResponse)
def vote_feedback_feature(
    id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    tenant_id = current_user.tenant_id
    feature = db.query(models.FeedbackRequest).filter(
        models.FeedbackRequest.id == id,
        models.FeedbackRequest.tenant_id == tenant_id
    ).first()
    
    if not feature:
        raise HTTPException(status_code=404, detail="Feature request not found")
        
    feature.votes += 1
    db.commit()
    db.refresh(feature)
    return feature
