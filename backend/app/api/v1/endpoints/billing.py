from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from typing import List, Optional

from app.database.session import get_db
from app.database import models
from app.api import deps

router = APIRouter()

class CheckoutRequest(BaseModel):
    tier: str  # starter, pro, enterprise
    billing_cycle: str  # monthly, annual

class InvoiceResponse(BaseModel):
    id: str
    date: datetime
    amount: float
    status: str
    tier: str

class UsageMetric(BaseModel):
    name: str
    current: int
    limit: int
    percent: float

class BillingStatusResponse(BaseModel):
    subscription_tier: str
    status: str
    billing_cycle: str
    next_payment_at: Optional[datetime] = None
    metrics: List[UsageMetric]

@router.get("/status", response_model=BillingStatusResponse)
def get_billing_status(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    tenant_id = current_user.tenant_id
    tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    # Fetch limits using existing helpers
    quotas = deps.get_tier_quotas(tenant.subscription_tier)

    # 1. Pipeline count
    current_pipes = (
        db.query(models.Pipeline)
        .filter(models.Pipeline.tenant_id == tenant_id, models.Pipeline.is_deleted == False)
        .count()
    )
    max_pipes = quotas["max_pipelines"]
    pipe_percent = min(100.0, (current_pipes / max_pipes * 100.0)) if max_pipes > 0 else (0.0 if max_pipes == 0 else 100.0)

    # 2. Connection count
    current_conns = (
        db.query(models.DataConnection)
        .filter(models.DataConnection.tenant_id == tenant_id, models.DataConnection.is_deleted == False)
        .count()
    )
    max_conns = quotas["max_connections"]
    conn_percent = min(100.0, (current_conns / max_conns * 100.0)) if max_conns > 0 else (0.0 if max_conns == 0 else 100.0)

    # 3. User count
    current_users = (
        db.query(models.User)
        .filter(models.User.tenant_id == tenant_id, models.User.is_active == True)
        .count()
    )
    max_users = tenant.license_max_users if tenant.license_max_users is not None else quotas["max_users"]
    user_percent = min(100.0, (current_users / max_users * 100.0)) if max_users > 0 else (0.0 if max_users == 0 else 100.0)

    # 4. Job runs today
    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    current_jobs = (
        db.query(models.ValidationJob)
        .filter(models.ValidationJob.tenant_id == tenant_id, models.ValidationJob.started_at >= today_start)
        .count()
    )
    max_jobs = quotas["max_jobs_per_day"]
    job_percent = min(100.0, (current_jobs / max_jobs * 100.0)) if max_jobs > 0 else (0.0 if max_jobs == 0 else 100.0)

    metrics = [
        UsageMetric(name="Pipelines", current=current_pipes, limit=max_pipes, percent=pipe_percent),
        UsageMetric(name="Data Connections", current=current_conns, limit=max_conns, percent=conn_percent),
        UsageMetric(name="Team Members", current=current_users, limit=max_users, percent=user_percent),
        UsageMetric(name="Daily Runs Today", current=current_jobs, limit=max_jobs, percent=job_percent),
    ]

    billing_cycle = "annual" if tenant.stripe_price_id and "annual" in tenant.stripe_price_id.lower() else "monthly"
    next_payment = datetime.utcnow() + timedelta(days=14) if tenant.subscription_tier != "free" else None

    return BillingStatusResponse(
        subscription_tier=tenant.subscription_tier,
        status=tenant.stripe_status or "active",
        billing_cycle=billing_cycle,
        next_payment_at=next_payment,
        metrics=metrics,
    )

@router.post("/checkout")
def create_checkout_session(
    payload: CheckoutRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    tenant_id = current_user.tenant_id
    tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    tier = payload.tier.lower()
    if tier not in ["free", "starter", "pro", "enterprise"]:
        raise HTTPException(status_code=400, detail="Invalid subscription tier")

    # Update subscription tier and mock fields
    tenant.subscription_tier = tier
    tenant.stripe_status = "active"
    tenant.stripe_price_id = f"price_{tier}_{payload.billing_cycle}"
    tenant.stripe_subscription_id = f"sub_mock_{tenant_id}_{int(datetime.utcnow().timestamp())}"
    tenant.stripe_customer_id = f"cus_mock_{tenant_id}"

    db.commit()
    db.refresh(tenant)

    # Log subscription update activity (avoid logging request payload fields)
    import logging
    logger = logging.getLogger("fastapi")
    logger.info(
        "[Billing] Tenant %s updated plan to %s by user_id=%s",
        tenant_id,
        tier,
        current_user.id,
    )

    return {
        "success": True,
        "message": f"Successfully updated subscription to {tier.capitalize()} ({payload.billing_cycle})",
        "session_url": "https://checkout.stripe.com/pay/mock_session_success",
    }

@router.get("/invoices", response_model=List[InvoiceResponse])
def get_billing_invoices(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    tenant_id = current_user.tenant_id
    tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    if tenant.subscription_tier == "free":
        return []

    # Generate a few mock invoices based on their current tier
    pricing_map = {
        "starter": 299.00,
        "pro": 999.00,
        "enterprise": 4999.00,
    }
    amount = pricing_map.get(tenant.subscription_tier, 0.0)
    cycle = "annual" if tenant.stripe_price_id and "annual" in tenant.stripe_price_id.lower() else "monthly"
    if cycle == "annual":
        amount = amount * 12 * 0.8  # 20% discount

    invoices = []
    now = datetime.utcnow()
    # Current period invoice
    invoices.append(InvoiceResponse(
        id=f"inv_{tenant_id}_1",
        date=now - timedelta(days=5),
        amount=amount,
        status="paid",
        tier=tenant.subscription_tier.capitalize()
    ))
    # Previous invoice if on monthly
    if cycle == "monthly":
        invoices.append(InvoiceResponse(
            id=f"inv_{tenant_id}_2",
            date=now - timedelta(days=35),
            amount=amount,
            status="paid",
            tier=tenant.subscription_tier.capitalize()
        ))

    return invoices
