"""
PostgreSQL-backed Strategy Persistence Layer for Dequa MCP v2.
Replaces in-memory TTL store. Ensures strategies survive restarts,
tracks versioned approvals, maintains audit history, and supports rollbacks.
Includes full Strategy Audit Trail in strategy_events.
"""

import time
import uuid
import logging
from datetime import datetime, timedelta, timezone
from typing import Dict, Any, Optional, List
from sqlalchemy.orm import Session
from app.database.session import SessionLocal
from app.database import models

logger = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(timezone.utc)


class PostgresStrategyStore:
    """
    Enterprise-grade PostgreSQL persistence for reconciliation strategies and audit trail.
    Enforces multi-tenant isolation, versioning, and auditable status transitions.
    """

    def record_event(
        self,
        strategy_id: str,
        tenant_id: int,
        user_id: Optional[str],
        event_type: str,
        details_json: Optional[Dict[str, Any]] = None,
        db: Optional[Session] = None
    ) -> str:
        """
        Appends an immutable audit event to strategy_events.
        Valid event types: CREATED, UPDATED, SIMULATED, APPROVED, REJECTED, EXECUTED, FAILED, ROLLED_BACK.
        """
        should_close = False
        if db is None:
            db = SessionLocal()
            should_close = True

        event_id = f"evt_{uuid.uuid4().hex[:12]}"
        try:
            event = models.StrategyEvent(
                id=event_id,
                strategy_id=strategy_id,
                tenant_id=tenant_id,
                user_id=user_id or "system",
                event_type=event_type,
                event_timestamp=_now(),
                details_json=details_json or {}
            )
            db.add(event)
            db.commit()
            logger.info(f"Audit event recorded: [{event_type}] for strategy {strategy_id} by {user_id}")
            return event_id
        except Exception as e:
            db.rollback()
            logger.error(f"Failed to record audit event: {e}")
            return ""
        finally:
            if should_close:
                db.close()

    def get_strategy_history(
        self,
        strategy_id: str,
        tenant_id: Optional[int] = None
    ) -> List[Dict[str, Any]]:
        """
        Retrieves the complete audit trail timeline for a strategy.
        """
        db: Session = SessionLocal()
        try:
            query = db.query(models.StrategyEvent).filter(
                models.StrategyEvent.strategy_id == strategy_id
            )
            if tenant_id is not None:
                query = query.filter(models.StrategyEvent.tenant_id == tenant_id)

            events = query.order_by(models.StrategyEvent.event_timestamp.asc()).all()

            return [
                {
                    "id": evt.id,
                    "strategy_id": evt.strategy_id,
                    "tenant_id": evt.tenant_id,
                    "user_id": evt.user_id,
                    "event_type": evt.event_type,
                    "event_timestamp": evt.event_timestamp.isoformat() if evt.event_timestamp else "",
                    "details_json": evt.details_json or {}
                }
                for evt in events
            ]
        finally:
            db.close()

    def save_strategy(self, strategy_data: Dict[str, Any]) -> str:
        """
        Persists a newly created reconciliation strategy to the database and records CREATED event.
        """
        db: Session = SessionLocal()
        try:
            strategy_id = strategy_data.get("strategy_id") or f"strat_{uuid.uuid4().hex[:8]}"
            tenant_id = strategy_data.get("tenant_id", 1)
            source_conn_id = strategy_data["source_connection_id"]
            target_conn_id = strategy_data["target_connection_id"]
            source_table = strategy_data["source_table"]
            target_table = strategy_data["target_table"]
            schema_hash = strategy_data.get("schema_hash", "")
            created_by = strategy_data.get("created_by", "system")
            status = strategy_data.get("status", "PENDING_APPROVAL")
            confidence_report = strategy_data.get("confidence_report", {})
            expires_at = _now() + timedelta(days=7)  # 7-day retention for strategies

            strategy_record = models.ReconciliationStrategy(
                id=strategy_id,
                tenant_id=tenant_id,
                source_conn_id=source_conn_id,
                target_conn_id=target_conn_id,
                source_table=source_table,
                target_table=target_table,
                created_by=created_by,
                approved_by=None,
                status=status,
                strategy_json=strategy_data,
                confidence_report=confidence_report,
                schema_hash=schema_hash,
                version=1,
                expires_at=expires_at,
                created_at=_now(),
                updated_at=_now()
            )

            db.add(strategy_record)
            db.commit()
            db.refresh(strategy_record)
            logger.info(f"Strategy {strategy_id} successfully persisted in PostgreSQL (Tenant: {tenant_id})")

            # Record CREATED audit event
            self.record_event(
                strategy_id=strategy_id,
                tenant_id=tenant_id,
                user_id=created_by,
                event_type="CREATED",
                details_json={
                    "source_table": source_table,
                    "target_table": target_table,
                    "schema_hash": schema_hash,
                    "confidence_summary": {
                        "auto_accept": len(strategy_data.get("direct_matches", [])),
                        "review_required": len(strategy_data.get("synonym_mappings", []))
                    }
                },
                db=db
            )

            return strategy_id
        except Exception as e:
            db.rollback()
            logger.error(f"Failed to persist strategy to database: {e}")
            raise
        finally:
            db.close()

    def get_strategy(self, strategy_id: str, tenant_id: Optional[int] = None) -> Optional[Dict[str, Any]]:
        """
        Retrieves a strategy by ID, with optional strict tenant boundary enforcement.
        """
        db: Session = SessionLocal()
        try:
            query = db.query(models.ReconciliationStrategy).filter(
                models.ReconciliationStrategy.id == strategy_id
            )
            if tenant_id is not None:
                query = query.filter(models.ReconciliationStrategy.tenant_id == tenant_id)

            rec = query.first()
            if not rec:
                return None

            data = dict(rec.strategy_json)
            data["strategy_id"] = rec.id
            data["tenant_id"] = rec.tenant_id
            data["source_connection_id"] = rec.source_conn_id
            data["target_connection_id"] = rec.target_conn_id
            data["source_table"] = rec.source_table
            data["target_table"] = rec.target_table
            data["status"] = rec.status
            data["created_by"] = rec.created_by
            data["approved_by"] = rec.approved_by
            data["schema_hash"] = rec.schema_hash
            data["version"] = rec.version
            data["confidence_report"] = rec.confidence_report
            data["created_at"] = str(rec.created_at)
            data["updated_at"] = str(rec.updated_at)
            return data
        finally:
            db.close()

    def update_strategy(
        self,
        strategy_id: str,
        updates: Dict[str, Any],
        tenant_id: Optional[int] = None,
        user_id: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        """
        Updates strategy status, approvals, and increments version for audit tracking.
        Also writes corresponding audit event to strategy_events.
        """
        db: Session = SessionLocal()
        try:
            query = db.query(models.ReconciliationStrategy).filter(
                models.ReconciliationStrategy.id == strategy_id
            )
            if tenant_id is not None:
                query = query.filter(models.ReconciliationStrategy.tenant_id == tenant_id)

            rec = query.first()
            if not rec:
                return None

            old_status = rec.status
            new_status = updates.get("status", old_status)

            # Track audit metadata
            if "status" in updates:
                rec.status = updates["status"]
            if "approved_by" in updates:
                rec.approved_by = updates["approved_by"]
            if "confidence_report" in updates:
                rec.confidence_report = updates["confidence_report"]

            # Merge JSON payload
            current_json = dict(rec.strategy_json)
            current_json.update(updates)
            rec.strategy_json = current_json

            # Bump version on state transition
            rec.version += 1
            rec.updated_at = _now()

            db.commit()
            db.refresh(rec)

            # Determine audit event type
            event_type = "UPDATED"
            if new_status != old_status:
                if new_status in ("APPROVED", "REJECTED", "SIMULATED", "EXECUTED", "FAILED"):
                    event_type = new_status

            effective_user = user_id or updates.get("approved_by") or rec.approved_by or rec.created_by or "system"
            self.record_event(
                strategy_id=strategy_id,
                tenant_id=rec.tenant_id,
                user_id=effective_user,
                event_type=event_type,
                details_json={
                    "old_status": old_status,
                    "new_status": new_status,
                    "version": rec.version,
                    "updates_summary": {k: str(v)[:200] for k, v in updates.items() if k != "strategy_json"}
                },
                db=db
            )

            return self.get_strategy(strategy_id, tenant_id=tenant_id)
        except Exception as e:
            db.rollback()
            logger.error(f"Failed to update strategy {strategy_id}: {e}")
            raise
        finally:
            db.close()

    def rollback_strategy(
        self,
        strategy_id: str,
        target_version: int,
        tenant_id: int,
        user_id: str
    ) -> Dict[str, Any]:
        """
        Rolls back an approved or executed strategy to PENDING_APPROVAL and records ROLLED_BACK event.
        """
        db: Session = SessionLocal()
        try:
            rec = db.query(models.ReconciliationStrategy).filter(
                models.ReconciliationStrategy.id == strategy_id,
                models.ReconciliationStrategy.tenant_id == tenant_id
            ).first()

            if not rec:
                return {"success": False, "message": f"Strategy {strategy_id} not found."}

            old_version = rec.version
            rec.status = "PENDING_APPROVAL"
            rec.approved_by = None
            rec.version += 1
            rec.updated_at = _now()

            db.commit()

            # Record ROLLED_BACK audit event
            self.record_event(
                strategy_id=strategy_id,
                tenant_id=tenant_id,
                user_id=user_id,
                event_type="ROLLED_BACK",
                details_json={
                    "target_version": target_version,
                    "previous_version": old_version,
                    "new_version": rec.version,
                    "reverted_to_status": "PENDING_APPROVAL"
                },
                db=db
            )

            return {
                "success": True,
                "strategy_id": strategy_id,
                "status": "PENDING_APPROVAL",
                "version": rec.version,
                "message": f"Strategy {strategy_id} rolled back to version {rec.version} (PENDING_APPROVAL) by {user_id}."
            }
        finally:
            db.close()

    def list_active_strategies(self, tenant_id: int, limit: int = 50, offset: int = 0) -> List[Dict[str, Any]]:
        """
        Lists tenant strategies with pagination.
        """
        db: Session = SessionLocal()
        try:
            records = db.query(models.ReconciliationStrategy).filter(
                models.ReconciliationStrategy.tenant_id == tenant_id
            ).order_by(
                models.ReconciliationStrategy.created_at.desc()
            ).offset(offset).limit(limit).all()

            return [
                {
                    "strategy_id": r.id,
                    "source_table": r.source_table,
                    "target_table": r.target_table,
                    "status": r.status,
                    "version": r.version,
                    "created_by": r.created_by,
                    "approved_by": r.approved_by,
                    "created_at": str(r.created_at),
                }
                for r in records
            ]
        finally:
            db.close()


# Global singleton instance backed by PostgreSQL / SQLite
strategy_store = PostgresStrategyStore()
