"""
Data Contract Service — Versioned Contracts with Schema Registry Integration

Provides data contract management with versioning, breaking change detection,
SLA definitions, and governance workflows.
"""

import json
import yaml
import logging
import re
from typing import Dict, List, Optional, Any, Tuple
from datetime import datetime
from enum import Enum
from dataclasses import dataclass

from sqlalchemy.orm import Session
from app.database import models
from app.database.session import SessionLocal
from app.services.schema_registry_service import (
    SchemaRegistryService,
    SchemaType,
    CompatibilityLevel,
    get_schema_registry_service,
)
from app.services.contract_service import DataContractEngine, contract_engine

logger = logging.getLogger(__name__)


class ContractStatus(str, Enum):
    DRAFT = "draft"
    ACTIVE = "active"
    DEPRECATED = "deprecated"
    ARCHIVED = "archived"


class BreakingChangePolicy(str, Enum):
    BLOCK = "BLOCK"
    WARN = "WARN"
    ALLOW = "ALLOW"


@dataclass
class ContractValidationResult:
    """Result of contract validation against live data."""
    is_valid: bool
    contract_id: int
    contract_version: int
    violations: List[Dict[str, Any]]
    warnings: List[Dict[str, Any]]
    quality_score: float
    freshness_check: Optional[Dict[str, Any]] = None


class DataContractService:
    """Service for managing versioned data contracts."""

    def __init__(self):
        self.schema_registry = get_schema_registry_service()
        self.contract_engine = contract_engine

    def _get_db(self) -> Session:
        return SessionLocal()

    def create_contract(
        self,
        db: Session,
        tenant_id: int,
        name: str,
        dataset_name: str,
        contract_definition: Dict[str, Any],
        owner_email: Optional[str] = None,
        owner_team: Optional[str] = None,
        description: Optional[str] = None,
        freshness_sla_hours: Optional[int] = None,
        quality_rules: Optional[List[Dict]] = None,
        breaking_change_policy: BreakingChangePolicy = BreakingChangePolicy.BLOCK,
        parent_contract_id: Optional[int] = None,
        created_by: Optional[str] = None,
    ) -> Tuple[Optional[models.DataContract], Dict[str, Any]]:
        """Create a new data contract."""
        # Determine next version
        version = 1
        if parent_contract_id:
            parent = db.query(models.DataContract).filter(
                models.DataContract.id == parent_contract_id,
                models.DataContract.tenant_id == tenant_id,
            ).first()
            if parent:
                version = parent.version + 1
            else:
                return None, {"status": "error", "message": "Parent contract not found"}
        else:
            # Check for existing contract with same dataset_name
            latest = db.query(models.DataContract).filter(
                models.DataContract.tenant_id == tenant_id,
                models.DataContract.dataset_name == dataset_name,
            ).order_by(models.DataContract.version.desc()).first()

            if latest:
                version = latest.version + 1

        # Validate contract definition structure
        validation_result = self._validate_contract_definition(contract_definition)
        if not validation_result["is_valid"]:
            return None, {"status": "error", "message": "Invalid contract definition", "errors": validation_result["errors"]}

        # If schema is provided, register with schema registry
        schema_registry_entry_id = None
        if "schema" in contract_definition:
            schema_data = contract_definition["schema"]
            if isinstance(schema_data, dict) and "type" in schema_data:
                schema_type = SchemaType(schema_data.get("type", "avro"))
                schema_definition = json.dumps(schema_data.get("definition", {}))

                subject = f"{dataset_name}-value"
                entry, reg_result = self.schema_registry.register_schema(
                    db=db,
                    tenant_id=tenant_id,
                    subject=subject,
                    schema_type=schema_type,
                    schema_definition=schema_definition,
                    compatibility_level=CompatibilityLevel.BACKWARD,
                    description=f"Schema for data contract: {name}",
                    created_by=created_by,
                )

                if reg_result["status"] == "success":
                    schema_registry_entry_id = entry.id
                else:
                    return None, reg_result

        # Create contract
        contract = models.DataContract(
            tenant_id=tenant_id,
            name=name,
            description=description,
            dataset_name=dataset_name,
            version=version,
            contract_definition=contract_definition,
            schema_registry_entry_id=schema_registry_entry_id,
            owner_email=owner_email,
            owner_team=owner_team,
            status=ContractStatus.DRAFT.value,
            freshness_sla_hours=freshness_sla_hours,
            quality_rules=quality_rules or [],
            breaking_change_policy=breaking_change_policy.value,
            parent_contract_id=parent_contract_id,
            created_by=created_by,
        )

        db.add(contract)
        db.commit()
        db.refresh(contract)

        return contract, {"status": "success", "message": "Contract created", "data": {
            "id": contract.id,
            "name": contract.name,
            "version": contract.version,
            "status": contract.status,
        }}

    def _validate_contract_definition(self, contract_definition: Dict[str, Any]) -> Dict[str, Any]:
        """Validate contract definition structure."""
        errors = []

        # Required fields
        if "schema" not in contract_definition:
            errors.append("Contract must have a 'schema' field")

        if "schema" in contract_definition:
            schema = contract_definition["schema"]
            if isinstance(schema, list):
                if not schema:
                    errors.append("Schema column list cannot be empty")
                else:
                    for idx, col in enumerate(schema):
                        if not isinstance(col, dict) or not ("column" in col or "name" in col):
                            errors.append(f"Column definition at index {idx} must specify 'column' or 'name'")
            elif isinstance(schema, dict):
                if "type" in schema and schema["type"] not in ["avro", "json_schema", "protobuf"]:
                    errors.append("Schema type must be one of: avro, json_schema, protobuf")
            else:
                errors.append("Schema must be an object or a list of column definitions")

        return {"is_valid": len(errors) == 0, "errors": errors}

    def activate_contract(self, db: Session, contract_id: int, activated_by: str) -> Dict[str, Any]:
        """Activate a draft contract."""
        contract = db.query(models.DataContract).filter(
            models.DataContract.id == contract_id,
        ).first()

        if not contract:
            return {"status": "error", "message": "Contract not found"}

        if contract.status != ContractStatus.DRAFT.value:
            return {"status": "error", "message": f"Contract is not in draft status (current: {contract.status})"}

        # Validate against live schema if connection info available
        if "connection_id" in contract.contract_definition and "table_name" in contract.contract_definition:
            validation = self.validate_against_database(db, contract_id)
            if not validation.is_valid and contract.breaking_change_policy == BreakingChangePolicy.BLOCK.value:
                return {"status": "error", "message": "Contract validation failed against live database", "violations": validation.violations}

        contract.status = ContractStatus.ACTIVE.value
        contract.activated_at = datetime.utcnow()
        db.commit()

        return {"status": "success", "message": "Contract activated"}

    def deprecate_contract(self, db: Session, contract_id: int, reason: str) -> Dict[str, Any]:
        """Deprecate an active contract."""
        contract = db.query(models.DataContract).filter(
            models.DataContract.id == contract_id,
        ).first()

        if not contract:
            return {"status": "error", "message": "Contract not found"}

        if contract.status != ContractStatus.ACTIVE.value:
            return {"status": "error", "message": f"Only active contracts can be deprecated (current: {contract.status})"}

        contract.status = ContractStatus.DEPRECATED.value
        contract.deprecated_at = datetime.utcnow()
        contract.changelog = (contract.changelog or "") + f"\n[{datetime.utcnow().isoformat()}] DEPRECATED: {reason}"
        db.commit()

        return {"status": "success", "message": "Contract deprecated"}

    def create_new_version(
        self,
        db: Session,
        contract_id: int,
        new_definition: Dict[str, Any],
        changelog: str,
        created_by: str,
    ) -> Tuple[Optional[models.DataContract], Dict[str, Any]]:
        """Create a new version of an existing contract."""
        parent = db.query(models.DataContract).filter(
            models.DataContract.id == contract_id,
        ).first()

        if not parent:
            return None, {"status": "error", "message": "Parent contract not found"}

        # Check breaking change policy
        if parent.breaking_change_policy == BreakingChangePolicy.BLOCK.value:
            # Validate compatibility with previous version
            compat_result = self._check_contract_compatibility(parent, new_definition)
            if not compat_result["is_compatible"]:
                return None, {
                    "status": "error",
                    "message": "Breaking changes detected and policy is BLOCK",
                    "violations": compat_result["violations"],
                }

        return self.create_contract(
            db=db,
            tenant_id=parent.tenant_id,
            name=parent.name,
            dataset_name=parent.dataset_name,
            contract_definition=new_definition,
            owner_email=parent.owner_email,
            owner_team=parent.owner_team,
            description=parent.description,
            freshness_sla_hours=parent.freshness_sla_hours,
            quality_rules=parent.quality_rules,
            breaking_change_policy=BreakingChangePolicy(parent.breaking_change_policy),
            parent_contract_id=parent.id,
            created_by=created_by,
        )

    def _check_contract_compatibility(
        self,
        existing_contract: models.DataContract,
        new_definition: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Check if new contract definition is compatible with existing."""
        violations = []

        existing_schema = existing_contract.contract_definition.get("schema", {})
        new_schema = new_definition.get("schema", {})

        if existing_schema.get("type") != new_schema.get("type"):
            violations.append({
                "type": "SCHEMA_TYPE_CHANGED",
                "message": f"Schema type changed from {existing_schema.get('type')} to {new_schema.get('type')}",
            })
            return {"is_compatible": False, "violations": violations}

        # Use schema registry compatibility check
        schema_type = SchemaType(existing_schema.get("type", "avro"))
        existing_def = json.dumps(existing_schema.get("definition", {}))
        new_def = json.dumps(new_schema.get("definition", {}))

        compat_result = self.schema_registry.check_compatibility(
            schema_type=schema_type,
            new_schema=new_def,
            existing_schema=existing_def,
            compatibility_level=CompatibilityLevel.BACKWARD,
        )

        return {
            "is_compatible": compat_result.is_compatible,
            "violations": compat_result.violations,
        }

    def validate_against_database(
        self,
        db: Session,
        contract_id: int,
        connection_id: Optional[int] = None,
        table_name: Optional[str] = None,
    ) -> ContractValidationResult:
        """Validate contract against live database schema."""
        contract = db.query(models.DataContract).filter(
            models.DataContract.id == contract_id,
        ).first()

        if not contract:
            return ContractValidationResult(
                is_valid=False,
                contract_id=contract_id,
                contract_version=0,
                violations=[{"type": "CONTRACT_NOT_FOUND", "message": "Contract not found"}],
                warnings=[],
                quality_score=0.0,
            )

        # Get connection and table from contract or parameters
        conn_id = connection_id or contract.contract_definition.get("connection_id")
        tbl_name = table_name or contract.contract_definition.get("table_name")

        if not conn_id or not tbl_name:
            return ContractValidationResult(
                is_valid=False,
                contract_id=contract.id,
                contract_version=contract.version,
                violations=[{"type": "MISSING_CONNECTION_INFO", "message": "Connection ID and table name required"}],
                warnings=[],
                quality_score=0.0,
            )

        if not self._is_safe_table_identifier(str(tbl_name)):
            return ContractValidationResult(
                is_valid=False,
                contract_id=contract.id,
                contract_version=contract.version,
                violations=[{"type": "INVALID_TABLE_NAME", "message": "Invalid table name format"}],
                warnings=[],
                quality_score=0.0,
            )

        # Fetch actual columns from database
        conn = db.query(models.DataConnection).filter(
            models.DataConnection.id == conn_id,
            models.DataConnection.tenant_id == contract.tenant_id,
        ).first()

        if not conn:
            return ContractValidationResult(
                is_valid=False,
                contract_id=contract.id,
                contract_version=contract.version,
                violations=[{"type": "CONNECTION_NOT_FOUND", "message": "Connection not found"}],
                warnings=[],
                quality_score=0.0,
            )

        from app.services.schema_extractor import fetch_columns_metadata

        try:
            columns_data = fetch_columns_metadata(conn.db_type, conn.connection_details, tbl_name)
            actual_columns = [
                {
                    "name": col.get("column_name", col.get("name")),
                    "type": col.get("data_type", col.get("type")),
                    "nullable": col.get("is_nullable", True),
                    "primary_key": col.get("primary_key", False),
                }
                for col in columns_data
            ]
        except Exception as e:
            return ContractValidationResult(
                is_valid=False,
                contract_id=contract.id,
                contract_version=contract.version,
                violations=[{"type": "SCHEMA_FETCH_ERROR", "message": f"Failed to fetch schema: {str(e)}"}],
                warnings=[],
                quality_score=0.0,
            )

        # Run contract validation
        contract_data = contract.contract_definition
        result = self.contract_engine.validate_contract(
            contract_data=contract_data,
            actual_columns=actual_columns,
            strict_mode=True,
        )

        # Check quality rules
        quality_violations = []
        quality_warnings = []
        if contract.quality_rules:
            quality_result = self._validate_quality_rules(conn, tbl_name, contract.quality_rules)
            quality_violations = quality_result.get("violations", [])
            quality_warnings = quality_result.get("warnings", [])

        # Check freshness SLA
        freshness_check = None
        if contract.freshness_sla_hours:
            freshness_check = self._check_freshness(conn, tbl_name, contract.freshness_sla_hours)
            if freshness_check and freshness_check.get("is_stale"):
                quality_violations.append({
                    "type": "FRESHNESS_SLA_VIOLATION",
                    "message": freshness_check.get("message", "Data freshness SLA violated"),
                    "details": freshness_check,
                })

        all_violations = result.get("violations", []) + quality_violations
        all_warnings = result.get("warnings", []) + quality_warnings

        # Calculate quality score (0-100)
        total_checks = len(actual_columns) + len(contract.quality_rules) + (1 if contract.freshness_sla_hours else 0)
        failed_checks = len(all_violations)
        quality_score = max(0, 100 - (failed_checks / max(1, total_checks) * 100))

        return ContractValidationResult(
            is_valid=result["is_valid"] and len(quality_violations) == 0,
            contract_id=contract.id,
            contract_version=contract.version,
            violations=all_violations,
            warnings=all_warnings,
            quality_score=quality_score,
            freshness_check=freshness_check,
        )

    def _is_safe_table_identifier(self, table_name: str) -> bool:
        """Allow only table or schema.table identifier forms."""
        if not table_name:
            return False
        value = table_name.strip()
        if not value:
            return False
        # Block obvious query/fragments and control/separator chars
        lowered = value.lower()
        if lowered.startswith("select") or value.startswith("("):
            return False
        if any(ch in value for ch in (";", "--", "/*", "*/", "\\", "\x00", "\n", "\r", "\t", " ")):
            return False
        # Accept: table or schema.table using letters/digits/underscore segments
        return re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?", value) is not None

    @staticmethod
    def _is_safe_column_identifier(column_name: str) -> bool:
        return bool(re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", column_name or ""))

    def _validate_quality_rules(
        self,
        conn: models.DataConnection,
        table_name: str,
        quality_rules: List[Dict],
    ) -> Dict[str, List[Dict]]:
        """Validate data quality rules against live data."""
        violations = []
        warnings = []

        from app.services.schema_extractor import ssh_tunnel_context, get_sqlalchemy_url
        from sqlalchemy import create_engine, text as sa_text

        try:
            with ssh_tunnel_context(conn.db_type, conn.connection_details) as local_port:
                url = get_sqlalchemy_url(conn.db_type, conn.connection_details, local_port)
                if not url:
                    return {"violations": [{"type": "CONFIG_ERROR", "message": "Unsupported database type"}], "warnings": []}

                engine = create_engine(url)
                parts = table_name.split(".")
                from sqlalchemy import MetaData, Table, func, or_, select
                reflected_table = Table(
                    parts[-1],
                    MetaData(),
                    schema=parts[0] if len(parts) == 2 else None,
                    autoload_with=engine,
                )

                for rule in quality_rules:
                    rule_type = rule.get("type")
                    column = rule.get("column")
                    if not self._is_safe_table_identifier(table_name):
                        raise ValueError(f"Invalid table identifier: {table_name}")
                    if not self._is_safe_column_identifier(str(column)):
                        raise ValueError(f"Invalid column identifier: {column}")
                    from app.services.validation_engine import _q, _qt
                    quoted_column = _q(str(column), conn.db_type)
                    quoted_table = _qt(table_name, conn.db_type)

                    if rule_type == "not_null":
                        sql = f'SELECT COUNT(*) FROM {quoted_table} WHERE {quoted_column} IS NULL'
                        with engine.connect() as connection:
                            null_count = connection.execute(sa_text(sql)).scalar()
                        if null_count > 0:
                            violations.append({
                                "type": "QUALITY_RULE_VIOLATION",
                                "rule": "not_null",
                                "column": column,
                                "message": f"Column '{column}' has {null_count} null values",
                                "count": null_count,
                            })

                    elif rule_type == "unique":
                        sql = f'SELECT COUNT(*) - COUNT(DISTINCT {quoted_column}) FROM {quoted_table}'
                        with engine.connect() as connection:
                            dup_count = connection.execute(sa_text(sql)).scalar()
                        if dup_count > 0:
                            violations.append({
                                "type": "QUALITY_RULE_VIOLATION",
                                "rule": "unique",
                                "column": column,
                                "message": f"Column '{column}' has {dup_count} duplicate values",
                                "count": dup_count,
                            })

                    elif rule_type == "range":
                        min_val = rule.get("min")
                        max_val = rule.get("max")
                        where_clauses = []
                        if min_val is not None:
                            where_clauses.append(f'{quoted_column} < :min_val')
                        if max_val is not None:
                            where_clauses.append(f'{quoted_column} > :max_val')
                        if where_clauses:
                            column_expression = reflected_table.c[str(column)]
                            range_predicates = []
                            if min_val is not None:
                                range_predicates.append(column_expression < min_val)
                            if max_val is not None:
                                range_predicates.append(column_expression > max_val)
                            with engine.connect() as connection:
                                out_of_range = connection.execute(
                                    select(func.count()).select_from(reflected_table).where(or_(*range_predicates))
                                ).scalar()
                            if out_of_range > 0:
                                violations.append({
                                    "type": "QUALITY_RULE_VIOLATION",
                                    "rule": "range",
                                    "column": column,
                                    "message": f"Column '{column}' has {out_of_range} values outside range [{min_val}, {max_val}]",
                                    "count": out_of_range,
                                })

        except Exception as e:
            violations.append({"type": "QUALITY_CHECK_ERROR", "message": str(e)})

        return {"violations": violations, "warnings": warnings}

    def _check_freshness(
        self,
        conn: models.DataConnection,
        table_name: str,
        sla_hours: int,
    ) -> Optional[Dict[str, Any]]:
        """Check data freshness against SLA."""
        from app.services.schema_extractor import ssh_tunnel_context, get_sqlalchemy_url
        from sqlalchemy import create_engine, text as sa_text, inspect

        try:
            with ssh_tunnel_context(conn.db_type, conn.connection_details) as local_port:
                url = get_sqlalchemy_url(conn.db_type, conn.connection_details, local_port)
                if not url:
                    return None

                engine = create_engine(url)
                insp = inspect(engine)

                # Find timestamp columns
                columns = insp.get_columns(table_name)
                timestamp_cols = [c["name"] for c in columns if "time" in str(c["type"]).lower() or "date" in str(c["type"]).lower()]

                if not timestamp_cols:
                    return {"is_stale": False, "message": "No timestamp column found for freshness check"}

                # Use the most recent timestamp column
                ts_col = timestamp_cols[0]
                from app.services.validation_engine import _q, _qt
                sql = f'SELECT MAX({_q(str(ts_col), conn.db_type)}) FROM {_qt(table_name, conn.db_type)}'

                with engine.connect() as connection:
                    max_ts = connection.execute(sa_text(sql)).scalar()

                if max_ts is None:
                    return {"is_stale": True, "message": "Table is empty", "last_timestamp": None}

                from datetime import datetime, timezone
                now = datetime.now(timezone.utc)
                if hasattr(max_ts, 'tzinfo') and max_ts.tzinfo is None:
                    max_ts = max_ts.replace(tzinfo=timezone.utc)

                hours_diff = (now - max_ts).total_seconds() / 3600
                is_stale = hours_diff > sla_hours

                return {
                    "is_stale": is_stale,
                    "last_timestamp": max_ts.isoformat(),
                    "hours_since_update": round(hours_diff, 2),
                    "sla_hours": sla_hours,
                    "message": f"Data is {hours_diff:.1f} hours old (SLA: {sla_hours}h)" if is_stale else f"Data is fresh ({hours_diff:.1f}h ago)",
                }

        except Exception as e:
            logger.warning(f"Freshness check failed: {e}")
            return None

    def get_contract(self, db: Session, contract_id: int) -> Optional[models.DataContract]:
        """Get a contract by ID."""
        return db.query(models.DataContract).filter(
            models.DataContract.id == contract_id,
        ).first()

    def get_contract_by_dataset(
        self,
        db: Session,
        tenant_id: int,
        dataset_name: str,
        version: Optional[int] = None,
    ) -> Optional[models.DataContract]:
        """Get contract by dataset name and optional version."""
        query = db.query(models.DataContract).filter(
            models.DataContract.tenant_id == tenant_id,
            models.DataContract.dataset_name == dataset_name,
        )

        if version:
            query = query.filter(models.DataContract.version == version)
        else:
            query = query.order_by(models.DataContract.version.desc())

        return query.first()

    def list_contracts(
        self,
        db: Session,
        tenant_id: int,
        status: Optional[ContractStatus] = None,
        dataset_name: Optional[str] = None,
    ) -> List[models.DataContract]:
        """List contracts for a tenant."""
        query = db.query(models.DataContract).filter(
            models.DataContract.tenant_id == tenant_id,
        )

        if status:
            query = query.filter(models.DataContract.status == status.value)

        if dataset_name:
            query = query.filter(models.DataContract.dataset_name == dataset_name)

        return query.order_by(models.DataContract.dataset_name, models.DataContract.version.desc()).all()

    def get_contract_versions(self, db: Session, tenant_id: int, dataset_name: str) -> List[models.DataContract]:
        """Get all versions of a contract for a dataset."""
        return db.query(models.DataContract).filter(
            models.DataContract.tenant_id == tenant_id,
            models.DataContract.dataset_name == dataset_name,
        ).order_by(models.DataContract.version.desc()).all()

    def get_active_contracts(self, db: Session, tenant_id: int) -> List[models.DataContract]:
        """Get all active contracts for a tenant."""
        return self.list_contracts(db, tenant_id, status=ContractStatus.ACTIVE)

    def export_contract_yaml(self, db: Session, contract_id: int) -> Optional[str]:
        """Export contract as YAML."""
        contract = self.get_contract(db, contract_id)
        if not contract:
            return None

        export_data = {
            "name": contract.name,
            "version": contract.version,
            "dataset_name": contract.dataset_name,
            "description": contract.description,
            "owner_email": contract.owner_email,
            "owner_team": contract.owner_team,
            "status": contract.status,
            "freshness_sla_hours": contract.freshness_sla_hours,
            "quality_rules": contract.quality_rules,
            "breaking_change_policy": contract.breaking_change_policy,
            "contract_definition": contract.contract_definition,
            "created_at": contract.created_at.isoformat() if contract.created_at else None,
            "activated_at": contract.activated_at.isoformat() if contract.activated_at else None,
        }

        return yaml.dump(export_data, default_flow_style=False, sort_keys=False)


def get_data_contract_service() -> DataContractService:
    """Get data contract service instance."""
    return DataContractService()
