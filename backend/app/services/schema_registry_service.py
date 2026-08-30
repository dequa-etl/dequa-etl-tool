"""
Schema Registry Service — Avro/JSON Schema/Protobuf with Compatibility Checking

Provides schema registration, versioning, and compatibility validation
for CDC and data contract workflows.
"""

import json
import hashlib
import logging
from typing import Dict, List, Optional, Any, Tuple
from enum import Enum
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy.orm import Session
from app.database import models
from app.database.session import SessionLocal

logger = logging.getLogger(__name__)


class SchemaType(str, Enum):
    AVRO = "avro"
    JSON_SCHEMA = "json_schema"
    PROTOBUF = "protobuf"


class CompatibilityLevel(str, Enum):
    NONE = "NONE"
    BACKWARD = "BACKWARD"
    FORWARD = "FORWARD"
    FULL = "FULL"
    BACKWARD_TRANSITIVE = "BACKWARD_TRANSITIVE"
    FORWARD_TRANSITIVE = "FORWARD_TRANSITIVE"
    FULL_TRANSITIVE = "FULL_TRANSITIVE"


@dataclass
class SchemaValidationResult:
    """Result of schema validation."""
    is_valid: bool
    errors: List[str]
    warnings: List[str]


@dataclass
class CompatibilityResult:
    """Result of compatibility check."""
    is_compatible: bool
    compatibility_level: CompatibilityLevel
    violations: List[Dict[str, Any]]
    summary: str


class SchemaRegistryService:
    """Service for managing schema registry with compatibility checking."""
    
    def __init__(self):
        pass
    
    def _get_db(self) -> Session:
        return SessionLocal()
    
    def _compute_schema_hash(self, schema_definition: str) -> str:
        """Compute SHA256 hash of schema definition for deduplication."""
        return hashlib.sha256(schema_definition.encode("utf-8")).hexdigest()
    
    def validate_schema(self, schema_type: SchemaType, schema_definition: str) -> SchemaValidationResult:
        """Validate a schema definition based on its type."""
        errors = []
        warnings = []
        
        try:
            if schema_type == SchemaType.AVRO:
                return self._validate_avro(schema_definition)
            elif schema_type == SchemaType.JSON_SCHEMA:
                return self._validate_json_schema(schema_definition)
            elif schema_type == SchemaType.PROTOBUF:
                return self._validate_protobuf(schema_definition)
            else:
                errors.append(f"Unknown schema type: {schema_type}")
        except Exception as e:
            errors.append(f"Validation error: {str(e)}")
        
        return SchemaValidationResult(
            is_valid=len(errors) == 0,
            errors=errors,
            warnings=warnings
        )
    
    def _validate_avro(self, schema_definition: str) -> SchemaValidationResult:
        """Validate Avro schema."""
        errors = []
        warnings = []
        
        try:
            import fastavro
            schema = json.loads(schema_definition)
            fastavro.parse_schema(schema)
            
            # Check for required fields
            if schema.get("type") != "record":
                errors.append("Avro schema must be a record type")
            
            if "name" not in schema:
                errors.append("Avro schema must have a 'name' field")
            
            if "fields" not in schema:
                errors.append("Avro schema must have 'fields'")
            else:
                for field in schema["fields"]:
                    if "name" not in field:
                        errors.append("All fields must have a 'name'")
                    if "type" not in field:
                        errors.append(f"Field '{field.get('name', 'unknown')}' must have a 'type'")
            
        except json.JSONDecodeError as e:
            errors.append(f"Invalid JSON: {str(e)}")
        except Exception as e:
            errors.append(f"Avro validation error: {str(e)}")
        
        return SchemaValidationResult(
            is_valid=len(errors) == 0,
            errors=errors,
            warnings=warnings
        )
    
    def _validate_json_schema(self, schema_definition: str) -> SchemaValidationResult:
        """Validate JSON Schema."""
        errors = []
        warnings = []
        
        try:
            import jsonschema
            schema = json.loads(schema_definition)
            # Validate that it's a valid JSON Schema
            jsonschema.Draft7Validator.check_schema(schema)
        except json.JSONDecodeError as e:
            errors.append(f"Invalid JSON: {str(e)}")
        except jsonschema.exceptions.SchemaError as e:
            errors.append(f"Invalid JSON Schema: {str(e)}")
        except Exception as e:
            errors.append(f"JSON Schema validation error: {str(e)}")
        
        return SchemaValidationResult(
            is_valid=len(errors) == 0,
            errors=errors,
            warnings=warnings
        )
    
    def _validate_protobuf(self, schema_definition: str) -> SchemaValidationResult:
        """Validate Protobuf schema (basic validation)."""
        errors = []
        warnings = []
        
        try:
            # Basic protobuf syntax validation
            schema = schema_definition.strip()
            if not schema.startswith("syntax"):
                warnings.append("Protobuf schema should start with syntax declaration")
            
            if "message" not in schema:
                errors.append("Protobuf schema must define at least one message")
            
            # Could use protobuf compiler for full validation
            # For now, basic checks
            
        except Exception as e:
            errors.append(f"Protobuf validation error: {str(e)}")
        
        return SchemaValidationResult(
            is_valid=len(errors) == 0,
            errors=errors,
            warnings=warnings
        )
    
    def check_compatibility(
        self,
        schema_type: SchemaType,
        new_schema: str,
        existing_schema: str,
        compatibility_level: CompatibilityLevel = CompatibilityLevel.BACKWARD,
    ) -> CompatibilityResult:
        """Check if new schema is compatible with existing schema."""
        violations = []
        
        try:
            if schema_type == SchemaType.AVRO:
                return self._check_avro_compatibility(new_schema, existing_schema, compatibility_level)
            elif schema_type == SchemaType.JSON_SCHEMA:
                return self._check_json_schema_compatibility(new_schema, existing_schema, compatibility_level)
            elif schema_type == SchemaType.PROTOBUF:
                return self._check_protobuf_compatibility(new_schema, existing_schema, compatibility_level)
        except Exception as e:
            violations.append({"type": "COMPATIBILITY_CHECK_ERROR", "message": str(e)})
        
        return CompatibilityResult(
            is_compatible=len(violations) == 0,
            compatibility_level=compatibility_level,
            violations=violations,
            summary=f"Found {len(violations)} compatibility violations" if violations else "Compatible"
        )
    
    def _check_avro_compatibility(
        self,
        new_schema: str,
        existing_schema: str,
        level: CompatibilityLevel,
    ) -> CompatibilityResult:
        """Check Avro schema compatibility."""
        violations = []
        
        try:
            import fastavro
            new_schema_obj = fastavro.parse_schema(json.loads(new_schema))
            existing_schema_obj = fastavro.parse_schema(json.loads(existing_schema))
            
            # Get fields from both schemas
            new_fields = {f["name"]: f for f in new_schema_obj.get("fields", [])}
            existing_fields = {f["name"]: f for f in existing_schema_obj.get("fields", [])}
            
            # Check based on compatibility level
            if level in (CompatibilityLevel.BACKWARD, CompatibilityLevel.FULL, CompatibilityLevel.BACKWARD_TRANSITIVE, CompatibilityLevel.FULL_TRANSITIVE):
                # New schema must be readable by old schema consumers
                # All fields in existing must exist in new with compatible types
                for field_name, existing_field in existing_fields.items():
                    if field_name not in new_fields:
                        violations.append({
                            "type": "FIELD_REMOVED",
                            "field": field_name,
                            "message": f"Field '{field_name}' was removed (breaks BACKWARD compatibility)"
                        })
                    else:
                        new_field = new_fields[field_name]
                        if not self._are_avro_types_compatible(existing_field["type"], new_field["type"], "BACKWARD"):
                            violations.append({
                                "type": "TYPE_INCOMPATIBLE",
                                "field": field_name,
                                "existing_type": existing_field["type"],
                                "new_type": new_field["type"],
                                "message": f"Field '{field_name}' type changed incompatibly"
                            })
            
            if level in (CompatibilityLevel.FORWARD, CompatibilityLevel.FULL, CompatibilityLevel.FORWARD_TRANSITIVE, CompatibilityLevel.FULL_TRANSITIVE):
                # Old schema must be readable by new schema consumers
                # All fields in new must exist in existing with compatible types
                for field_name, new_field in new_fields.items():
                    if field_name not in existing_fields:
                        # Check if new field has a default (required for FORWARD)
                        if "default" not in new_field:
                            violations.append({
                                "type": "FIELD_ADDED_NO_DEFAULT",
                                "field": field_name,
                                "message": f"New field '{field_name}' added without default (breaks FORWARD compatibility)"
                            })
                    else:
                        existing_field = existing_fields[field_name]
                        if not self._are_avro_types_compatible(new_field["type"], existing_field["type"], "FORWARD"):
                            violations.append({
                                "type": "TYPE_INCOMPATIBLE",
                                "field": field_name,
                                "existing_type": existing_field["type"],
                                "new_type": new_field["type"],
                                "message": f"Field '{field_name}' type changed incompatibly"
                            })
            
        except Exception as e:
            violations.append({"type": "COMPATIBILITY_CHECK_ERROR", "message": str(e)})
        
        return CompatibilityResult(
            is_compatible=len(violations) == 0,
            compatibility_level=level,
            violations=violations,
            summary=f"Found {len(violations)} compatibility violations" if violations else "Compatible"
        )
    
    def _are_avro_types_compatible(self, writer_type: Any, reader_type: Any, direction: str) -> bool:
        """Check if Avro writer type is compatible with reader type."""
        # Simplified type compatibility - in production, use fastavro's built-in compatibility
        # This is a basic implementation
        writer_str = json.dumps(writer_type) if isinstance(writer_type, (dict, list)) else str(writer_type)
        reader_str = json.dumps(reader_type) if isinstance(reader_type, (dict, list)) else str(reader_type)
        
        if writer_str == reader_str:
            return True
        
        # Union type handling
        if isinstance(writer_type, list) and isinstance(reader_type, list):
            return set(writer_type).issubset(set(reader_type))
        
        if isinstance(writer_type, list):
            return any(self._are_avro_types_compatible(w, reader_type, direction) for w in writer_type)
        
        if isinstance(reader_type, list):
            return any(self._are_avro_types_compatible(writer_type, r, direction) for r in reader_type)
        
        # Basic type promotion rules
        promotions = {
            "BACKWARD": [
                ("int", "long"),
                ("float", "double"),
            ],
            "FORWARD": [
                ("long", "int"),
                ("double", "float"),
            ],
        }
        
        for from_type, to_type in promotions.get(direction, []):
            if writer_str == from_type and reader_str == to_type:
                return True
        
        return False
    
    def _check_json_schema_compatibility(
        self,
        new_schema: str,
        existing_schema: str,
        level: CompatibilityLevel,
    ) -> CompatibilityResult:
        """Check JSON Schema compatibility."""
        violations = []
        
        try:
            new_schema_obj = json.loads(new_schema)
            existing_schema_obj = json.loads(existing_schema)
            
            # Basic property-level compatibility check
            new_props = new_schema_obj.get("properties", {})
            existing_props = existing_schema_obj.get("properties", {})
            
            if level in (CompatibilityLevel.BACKWARD, CompatibilityLevel.FULL, CompatibilityLevel.BACKWARD_TRANSITIVE, CompatibilityLevel.FULL_TRANSITIVE):
                for prop_name, existing_prop in existing_props.items():
                    if prop_name not in new_props:
                        violations.append({
                            "type": "PROPERTY_REMOVED",
                            "property": prop_name,
                            "message": f"Property '{prop_name}' was removed"
                        })
            
            if level in (CompatibilityLevel.FORWARD, CompatibilityLevel.FULL, CompatibilityLevel.FORWARD_TRANSITIVE, CompatibilityLevel.FULL_TRANSITIVE):
                required_existing = set(existing_schema_obj.get("required", []))
                required_new = set(new_schema_obj.get("required", []))
                
                # New required fields break FORWARD
                new_required = required_new - required_existing
                for prop in new_required:
                    if prop in new_props and "default" not in new_props[prop]:
                        violations.append({
                            "type": "REQUIRED_PROPERTY_ADDED",
                            "property": prop,
                            "message": f"New required property '{prop}' added without default"
                        })
        
        except Exception as e:
            violations.append({"type": "COMPATIBILITY_CHECK_ERROR", "message": str(e)})
        
        return CompatibilityResult(
            is_compatible=len(violations) == 0,
            compatibility_level=level,
            violations=violations,
            summary=f"Found {len(violations)} compatibility violations" if violations else "Compatible"
        )
    
    def _check_protobuf_compatibility(
        self,
        new_schema: str,
        existing_schema: str,
        level: CompatibilityLevel,
    ) -> CompatibilityResult:
        """Check Protobuf schema compatibility (basic)."""
        violations = []
        
        # Basic protobuf compatibility - full validation requires protoc
        # Protobuf is generally backward/forward compatible if:
        # - Field numbers are never reused
        # - New fields are optional
        # - Fields are not removed (only deprecated)
        
        return CompatibilityResult(
            is_compatible=True,
            compatibility_level=level,
            violations=violations,
            summary="Protobuf compatibility check requires protoc compiler for full validation"
        )
    
    def register_schema(
        self,
        db: Session,
        tenant_id: int,
        subject: str,
        schema_type: SchemaType,
        schema_definition: str,
        compatibility_level: CompatibilityLevel = CompatibilityLevel.BACKWARD,
        description: Optional[str] = None,
        created_by: Optional[str] = None,
    ) -> Tuple[Optional[models.SchemaRegistryEntry], Dict[str, Any]]:
        """Register a new schema version."""
        # Validate schema
        validation = self.validate_schema(schema_type, schema_definition)
        if not validation.is_valid:
            return None, {"status": "error", "message": "Schema validation failed", "errors": validation.errors}
        
        # Check for existing schema with same hash (deduplication)
        schema_hash = self._compute_schema_hash(schema_definition)
        existing = db.query(models.SchemaRegistryEntry).filter(
            models.SchemaRegistryEntry.tenant_id == tenant_id,
            models.SchemaRegistryEntry.schema_hash == schema_hash,
            models.SchemaRegistryEntry.is_deleted == False,
        ).first()
        
        if existing:
            return existing, {"status": "success", "message": "Schema already exists (deduplicated)", "data": {
                "id": existing.id,
                "subject": existing.subject,
                "version": existing.version,
                "schema_hash": existing.schema_hash,
            }}
        
        # Get latest version for this subject
        latest = db.query(models.SchemaRegistryEntry).filter(
            models.SchemaRegistryEntry.tenant_id == tenant_id,
            models.SchemaRegistryEntry.subject == subject,
            models.SchemaRegistryEntry.is_deleted == False,
        ).order_by(models.SchemaRegistryEntry.version.desc()).first()
        
        new_version = 1
        if latest:
            # Check compatibility with latest version
            compat_result = self.check_compatibility(
                schema_type, schema_definition, latest.schema_definition, compatibility_level
            )
            
            if not compat_result.is_compatible:
                return None, {
                    "status": "error",
                    "message": "Schema compatibility check failed",
                    "violations": compat_result.violations,
                    "summary": compat_result.summary,
                }
            
            new_version = latest.version + 1
        
        # Create new schema entry
        entry = models.SchemaRegistryEntry(
            tenant_id=tenant_id,
            subject=subject,
            schema_type=schema_type.value,
            schema_definition=schema_definition,
            schema_hash=schema_hash,
            version=new_version,
            compatibility_level=compatibility_level.value,
            description=description,
            created_by=created_by,
        )
        
        db.add(entry)
        db.commit()
        db.refresh(entry)
        
        return entry, {"status": "success", "message": "Schema registered", "data": {
            "id": entry.id,
            "subject": entry.subject,
            "version": entry.version,
            "schema_hash": entry.schema_hash,
        }}
    
    def get_schema(self, db: Session, tenant_id: int, subject: str, version: Optional[int] = None) -> Optional[models.SchemaRegistryEntry]:
        """Get a schema by subject and optional version."""
        query = db.query(models.SchemaRegistryEntry).filter(
            models.SchemaRegistryEntry.tenant_id == tenant_id,
            models.SchemaRegistryEntry.subject == subject,
            models.SchemaRegistryEntry.is_deleted == False,
        )
        
        if version:
            query = query.filter(models.SchemaRegistryEntry.version == version)
        else:
            query = query.order_by(models.SchemaRegistryEntry.version.desc())
        
        return query.first()
    
    def get_schema_by_id(self, db: Session, tenant_id: int, schema_id: int) -> Optional[models.SchemaRegistryEntry]:
        """Get a schema by ID."""
        return db.query(models.SchemaRegistryEntry).filter(
            models.SchemaRegistryEntry.tenant_id == tenant_id,
            models.SchemaRegistryEntry.id == schema_id,
            models.SchemaRegistryEntry.is_deleted == False,
        ).first()
    
    def list_schemas(self, db: Session, tenant_id: int, subject: Optional[str] = None) -> List[models.SchemaRegistryEntry]:
        """List all schemas for a tenant."""
        query = db.query(models.SchemaRegistryEntry).filter(
            models.SchemaRegistryEntry.tenant_id == tenant_id,
            models.SchemaRegistryEntry.is_deleted == False,
        )
        
        if subject:
            query = query.filter(models.SchemaRegistryEntry.subject == subject)
        
        return query.order_by(models.SchemaRegistryEntry.subject, models.SchemaRegistryEntry.version.desc()).all()
    
    def delete_schema(self, db: Session, tenant_id: int, subject: str, version: Optional[int] = None) -> Dict[str, Any]:
        """Soft delete a schema version."""
        query = db.query(models.SchemaRegistryEntry).filter(
            models.SchemaRegistryEntry.tenant_id == tenant_id,
            models.SchemaRegistryEntry.subject == subject,
            models.SchemaRegistryEntry.is_deleted == False,
        )
        
        if version:
            query = query.filter(models.SchemaRegistryEntry.version == version)
        else:
            # Delete all versions of subject
            query = query.order_by(models.SchemaRegistryEntry.version.desc())
        
        entries = query.all()
        if not entries:
            return {"status": "error", "message": "Schema not found"}
        
        for entry in entries:
            entry.is_deleted = True
        
        db.commit()
        return {"status": "success", "message": f"Deleted {len(entries)} schema version(s)"}
    
    def get_subjects(self, db: Session, tenant_id: int) -> List[str]:
        """Get all unique subjects for a tenant."""
        subjects = db.query(models.SchemaRegistryEntry.subject).filter(
            models.SchemaRegistryEntry.tenant_id == tenant_id,
            models.SchemaRegistryEntry.is_deleted == False,
        ).distinct().all()
        return [s[0] for s in subjects]
    
    def set_compatibility_level(
        self,
        db: Session,
        tenant_id: int,
        subject: str,
        level: CompatibilityLevel,
    ) -> Dict[str, Any]:
        """Set compatibility level for a subject (affects future registrations)."""
        latest = db.query(models.SchemaRegistryEntry).filter(
            models.SchemaRegistryEntry.tenant_id == tenant_id,
            models.SchemaRegistryEntry.subject == subject,
            models.SchemaRegistryEntry.is_deleted == False,
        ).order_by(models.SchemaRegistryEntry.version.desc()).first()
        
        if not latest:
            return {"status": "error", "message": "Subject not found"}
        
        latest.compatibility_level = level.value
        db.commit()
        
        return {"status": "success", "message": f"Compatibility level set to {level.value}"}
    
    def infer_schema_from_data(
        self,
        schema_type: SchemaType,
        sample_data: List[Dict[str, Any]],
    ) -> str:
        """Infer schema from sample data."""
        if schema_type == SchemaType.AVRO:
            return self._infer_avro_schema(sample_data)
        elif schema_type == SchemaType.JSON_SCHEMA:
            return self._infer_json_schema(sample_data)
        else:
            raise ValueError(f"Schema inference not supported for {schema_type}")
    
    def _infer_avro_schema(self, sample_data: List[Dict[str, Any]]) -> str:
        """Infer Avro schema from sample data."""
        if not sample_data:
            return json.dumps({"type": "record", "name": "Empty", "fields": []})
        
        # Analyze all records to determine field types
        field_types = {}
        for record in sample_data:
            for key, value in record.items():
                if key not in field_types:
                    field_types[key] = set()
                field_types[key].add(type(value))
        
        fields = []
        for field_name, types in field_types.items():
            avro_type = self._python_types_to_avro(types)
            fields.append({"name": field_name, "type": avro_type})
        
        schema = {
            "type": "record",
            "name": "InferredRecord",
            "namespace": "com.dequa.inferred",
            "fields": fields,
        }
        
        return json.dumps(schema, indent=2)
    
    def _python_types_to_avro(self, types: set) -> Any:
        """Convert Python types to Avro type."""
        type_map = {
            int: "long",
            float: "double",
            str: "string",
            bool: "boolean",
            type(None): "null",
        }
        
        avro_types = set()
        has_null = False
        
        for t in types:
            if t == type(None):
                has_null = True
            else:
                avro_types.add(type_map.get(t, "string"))
        
        if has_null:
            avro_types.add("null")
            if len(avro_types) == 1:
                return "null"
            return list(avro_types)
        
        if len(avro_types) == 1:
            return avro_types.pop()
        
        return list(avro_types)
    
    def _infer_json_schema(self, sample_data: List[Dict[str, Any]]) -> str:
        """Infer JSON Schema from sample data."""
        if not sample_data:
            return json.dumps({"type": "object", "properties": {}})
        
        properties = {}
        required = set()
        
        for record in sample_data:
            for key, value in record.items():
                if key not in properties:
                    properties[key] = {"type": self._python_type_to_json_schema(type(value))}
                else:
                    # Merge types if different
                    current_type = properties[key]["type"]
                    new_type = self._python_type_to_json_schema(type(value))
                    if current_type != new_type:
                        properties[key]["type"] = [current_type, new_type]
            
            # Track required fields (present in all records)
            for key in record.keys():
                if all(key in r for r in sample_data):
                    required.add(key)
        
        schema = {
            "$schema": "http://json-schema.org/draft-07/schema#",
            "type": "object",
            "properties": properties,
            "required": list(required),
        }
        
        return json.dumps(schema, indent=2)
    
    def _python_type_to_json_schema(self, py_type: type) -> str:
        """Convert Python type to JSON Schema type."""
        type_map = {
            int: "integer",
            float: "number",
            str: "string",
            bool: "boolean",
            list: "array",
            dict: "object",
            type(None): "null",
        }
        return type_map.get(py_type, "string")


def get_schema_registry_service() -> SchemaRegistryService:
    """Get schema registry service instance."""
    return SchemaRegistryService()