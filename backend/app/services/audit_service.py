import logging
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from sqlalchemy.orm import Session
from app.database import models

logger = logging.getLogger("audit_service")

class AuditService:
    @staticmethod
    def record_audit_log(
        db: Session,
        tenant_id: int,
        actor_email: str,
        action: str,
        entity_type: str,
        entity_id: Optional[int] = None,
        changes: Optional[Dict[str, Any]] = None
    ) -> models.GlobalAuditLog:
        """
        Record a tamper-evident audit entry into the tenant's global audit trail.
        Captures entity creations, mutations, role elevations, and deletions for SOC2 compliance.
        """
        try:
            log_entry = models.GlobalAuditLog(
                tenant_id=tenant_id,
                actor_email=actor_email,
                action=action,
                entity_type=entity_type,
                entity_id=entity_id,
                changes=changes or {},
                created_at=datetime.now(timezone.utc)
            )
            db.add(log_entry)
            db.commit()
            db.refresh(log_entry)
            logger.info(
                f"[AUDIT] Tenant {tenant_id} | {actor_email} executed '{action}' on {entity_type} #{entity_id}"
            )
            return log_entry
        except Exception as e:
            db.rollback()
            logger.error(f"Failed to persist global audit log: {e}")
            raise

audit_service = AuditService()
