"""
E10 — GraphQL API Layer (Strawberry)

Exposes Pipeline, Job, and Connection queries via a GraphQL endpoint
at /api/v1/graphql.  Uses strawberry-graphql with FastAPI integration.
"""

import strawberry
from strawberry.fastapi import GraphQLRouter
from typing import List, Optional
from datetime import datetime

from sqlalchemy.orm import Session
from app.database.session import SessionLocal
from app.database import models


# ── Strawberry Types ─────────────────────────────────────────────────────────

@strawberry.type
class ConnectionType:
    id: int
    name: str
    db_type: str
    tenant_id: int
    is_deleted: bool


@strawberry.type
class JobType:
    id: int
    pipeline_id: int
    status: str
    progress_percent: int
    current_step: Optional[str]
    estimated_duration_seconds: Optional[int]
    started_at: Optional[str]
    completed_at: Optional[str]
    ai_root_cause_analysis: Optional[str]


@strawberry.type
class PipelineType:
    id: int
    name: str
    description: Optional[str]
    source_table: Optional[str]
    target_table: Optional[str]
    status: str
    is_scheduled: bool
    schedule_interval: Optional[str]
    is_incremental: bool
    folder: Optional[str]
    tenant_id: int

    @strawberry.field
    def jobs(self, limit: int = 10) -> List[JobType]:
        db: Session = SessionLocal()
        try:
            rows = (
                db.query(models.ValidationJob)
                .filter(models.ValidationJob.pipeline_id == self.id)
                .order_by(models.ValidationJob.started_at.desc())
                .limit(limit)
                .all()
            )
            return [
                JobType(
                    id=j.id,
                    pipeline_id=j.pipeline_id,
                    status=j.status,
                    progress_percent=j.progress_percent or 0,
                    current_step=j.current_step,
                    estimated_duration_seconds=j.estimated_duration_seconds,
                    started_at=j.started_at.isoformat() + "Z" if j.started_at else None,
                    completed_at=j.completed_at.isoformat() + "Z" if j.completed_at else None,
                    ai_root_cause_analysis=j.ai_root_cause_analysis,
                )
                for j in rows
            ]
        finally:
            db.close()


@strawberry.type
class TenantType:
    id: int
    name: str
    subscription_tier: Optional[str]
    created_at: Optional[str]


@strawberry.type
class DashboardSummary:
    total_pipelines: int
    active_pipelines: int
    total_jobs: int
    passed_jobs: int
    failed_jobs: int
    pass_rate: float
    total_connections: int


# ── Query Root ───────────────────────────────────────────────────────────────

@strawberry.type
class Query:
    @strawberry.field
    def pipelines(
        self,
        tenant_id: Optional[int] = None,
        status: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> List[PipelineType]:
        db: Session = SessionLocal()
        try:
            q = db.query(models.Pipeline).filter(models.Pipeline.is_deleted == False)
            if tenant_id is not None:
                q = q.filter(models.Pipeline.tenant_id == tenant_id)
            if status is not None:
                q = q.filter(models.Pipeline.status == status)
            rows = q.order_by(models.Pipeline.id.desc()).offset(offset).limit(limit).all()
            return [
                PipelineType(
                    id=p.id,
                    name=p.name,
                    description=p.description,
                    source_table=p.source_table,
                    target_table=p.target_table,
                    status=p.status or "active",
                    is_scheduled=p.is_scheduled or False,
                    schedule_interval=p.schedule_interval,
                    is_incremental=p.is_incremental or False,
                    folder=p.folder,
                    tenant_id=p.tenant_id,
                )
                for p in rows
            ]
        finally:
            db.close()

    @strawberry.field
    def jobs(
        self,
        pipeline_id: Optional[int] = None,
        status: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> List[JobType]:
        db: Session = SessionLocal()
        try:
            q = db.query(models.ValidationJob)
            if pipeline_id is not None:
                q = q.filter(models.ValidationJob.pipeline_id == pipeline_id)
            if status is not None:
                q = q.filter(models.ValidationJob.status == status)
            rows = q.order_by(models.ValidationJob.started_at.desc()).offset(offset).limit(limit).all()
            return [
                JobType(
                    id=j.id,
                    pipeline_id=j.pipeline_id,
                    status=j.status,
                    progress_percent=j.progress_percent or 0,
                    current_step=j.current_step,
                    estimated_duration_seconds=j.estimated_duration_seconds,
                    started_at=j.started_at.isoformat() + "Z" if j.started_at else None,
                    completed_at=j.completed_at.isoformat() + "Z" if j.completed_at else None,
                    ai_root_cause_analysis=j.ai_root_cause_analysis,
                )
                for j in rows
            ]
        finally:
            db.close()

    @strawberry.field
    def connections(
        self,
        tenant_id: Optional[int] = None,
        db_type: Optional[str] = None,
        limit: int = 50,
    ) -> List[ConnectionType]:
        db: Session = SessionLocal()
        try:
            q = db.query(models.DataConnection).filter(models.DataConnection.is_deleted == False)
            if tenant_id is not None:
                q = q.filter(models.DataConnection.tenant_id == tenant_id)
            if db_type is not None:
                q = q.filter(models.DataConnection.db_type == db_type)
            rows = q.order_by(models.DataConnection.id.desc()).limit(limit).all()
            return [
                ConnectionType(
                    id=c.id,
                    name=c.name,
                    db_type=c.db_type,
                    tenant_id=c.tenant_id,
                    is_deleted=c.is_deleted or False,
                )
                for c in rows
            ]
        finally:
            db.close()

    @strawberry.field
    def tenants(self, limit: int = 50) -> List[TenantType]:
        db: Session = SessionLocal()
        try:
            rows = db.query(models.Tenant).limit(limit).all()
            return [
                TenantType(
                    id=t.id,
                    name=t.name,
                    subscription_tier=t.subscription_tier,
                    created_at=t.created_at.isoformat() + "Z" if t.created_at else None,
                )
                for t in rows
            ]
        finally:
            db.close()

    @strawberry.field
    def dashboard_summary(self, tenant_id: Optional[int] = None) -> DashboardSummary:
        db: Session = SessionLocal()
        try:
            pq = db.query(models.Pipeline).filter(models.Pipeline.is_deleted == False)
            jq = db.query(models.ValidationJob)
            cq = db.query(models.DataConnection).filter(models.DataConnection.is_deleted == False)
            if tenant_id is not None:
                pq = pq.filter(models.Pipeline.tenant_id == tenant_id)
                jq = jq.filter(models.ValidationJob.tenant_id == tenant_id)
                cq = cq.filter(models.DataConnection.tenant_id == tenant_id)

            total_pipes = pq.count()
            active_pipes = pq.filter(models.Pipeline.status == "active").count()
            total_jobs = jq.count()
            passed = jq.filter(models.ValidationJob.status == "passed").count()
            failed = jq.filter(models.ValidationJob.status == "failed").count()
            pass_rate = (passed / total_jobs * 100) if total_jobs > 0 else 0.0
            total_conns = cq.count()

            return DashboardSummary(
                total_pipelines=total_pipes,
                active_pipelines=active_pipes,
                total_jobs=total_jobs,
                passed_jobs=passed,
                failed_jobs=failed,
                pass_rate=round(pass_rate, 1),
                total_connections=total_conns,
            )
        finally:
            db.close()


# ── Build schema & router ────────────────────────────────────────────────────

schema = strawberry.Schema(query=Query)

graphql_app = GraphQLRouter(schema)
