from sqlalchemy import Column, Integer, String, Boolean, ForeignKey, DateTime, Enum, JSON, Text, Float
from sqlalchemy.orm import relationship, declarative_base
from sqlalchemy.types import TypeDecorator
from datetime import datetime
import enum

from app.core.security import encrypt_credential, decrypt_credential

Base = declarative_base()

class RoleEnum(enum.Enum):
    SUPERADMIN = "superadmin"
    TENANT_ADMIN = "tenant_admin"
    DATA_ENGINEER = "data_engineer"
    ADMIN = "admin"
    APPROVER = "approver"
    ANALYST = "analyst"
    VIEWER = "viewer"
    SYSTEM_ADMIN = "system_admin"

class EnvironmentRoleEnum(enum.Enum):
    NONE = "none"
    VIEWER = "viewer"
    ENGINEER = "engineer"
    ADMIN = "admin"

class Tenant(Base):
    """
    Core Tenant model for SaaS Multi-tenancy.
    Every other entity will be linked to a tenant_id.
    """
    __tablename__ = "tenants"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, nullable=False)
    branding_config = Column(JSON) # e.g. {"logo_url": "...", "primary_color": "#fff"}
    subscription_tier = Column(String, default="free")
    created_at = Column(DateTime, default=datetime.utcnow)
    ip_allowlist = Column(JSON, nullable=True) # list of allowed IP patterns (e.g. ["127.0.0.1", "192.168.1.*"])

    # Stripe subscription details
    stripe_customer_id = Column(String, nullable=True)
    stripe_subscription_id = Column(String, nullable=True)
    stripe_price_id = Column(String, nullable=True)
    stripe_status = Column(String, default="active")
    trial_ends_at = Column(DateTime, nullable=True)

    # License management
    license_key = Column(String, nullable=True)
    license_tier = Column(String, default='trial')
    license_expires_at = Column(DateTime, nullable=True)
    license_max_users = Column(Integer, default=4)
    license_customer_name = Column(String, nullable=True)

    users = relationship("User", back_populates="tenant")
    pipelines = relationship("Pipeline", back_populates="tenant")
    connections = relationship("DataConnection", back_populates="tenant")
    notification_channels = relationship("NotificationChannel", back_populates="tenant", cascade="all, delete-orphan")
    alert_feeds = relationship("AlertFeed", back_populates="tenant", cascade="all, delete-orphan")
    format_profiles = relationship("FormatProfile", back_populates="tenant", cascade="all, delete-orphan")
    llm_provider_configs = relationship("LLMProviderConfig", back_populates="tenant", cascade="all, delete-orphan")


class TenantAwareBase(Base):
    """
    Abstract base class ensuring row-level multi-tenancy.
    All models inheriting this will require a tenant_id.
    """
    __abstract__ = True
    tenant_id = Column(Integer, ForeignKey("tenants.id"), nullable=False, index=True)

class Environment(TenantAwareBase):
    """
    A tenant-scoped deployment environment (e.g. Production, Staging).
    Pipelines/connections/jobs/incidents/alerts/reports are scoped to one of these.
    """
    __tablename__ = "environments"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)   # slug, unique per tenant
    label = Column(String, nullable=False)
    color = Column(String, default="blue", nullable=False)
    description = Column(String, nullable=True)
    is_prod = Column(Boolean, default=False, nullable=False)
    is_default = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    tenant = relationship("Tenant")


class User(TenantAwareBase):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=True)
    oauth_provider = Column(String, nullable=True)   # 'google' | 'microsoft' | None
    oauth_id = Column(String, nullable=True)          # provider's opaque user ID
    role = Column(Enum(RoleEnum), default=RoleEnum.VIEWER, nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    last_login_at = Column(DateTime, nullable=True)

    # Self-serve access request — set when a user signs up and awaits admin approval
    approval_requested_at = Column(DateTime, nullable=True)

    # Account lockout
    failed_login_attempts = Column(Integer, default=0, nullable=False)
    locked_until = Column(DateTime, nullable=True)

    # Password reset
    password_reset_token_hash = Column(String, nullable=True)
    password_reset_expires_at = Column(DateTime, nullable=True)

    # TOTP 2FA
    totp_secret = Column(String, nullable=True)
    totp_enabled = Column(Boolean, default=False, nullable=False)

    # Email Verification (SaaS onboarding gate)
    email_verified = Column(Boolean, default=True, nullable=False)
    email_verification_token = Column(String, nullable=True)

    tenant = relationship("Tenant", back_populates="users")
    api_keys = relationship("ApiKey", back_populates="user", cascade="all, delete-orphan")
    environment_permissions = relationship("UserEnvironmentPermission", back_populates="user", cascade="all, delete-orphan")


class ApiKey(TenantAwareBase):
    """Programmatic API access keys — stored as prefix + sha256 hash, never raw."""
    __tablename__ = "api_keys"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String, nullable=False)
    key_prefix = Column(String, nullable=False)
    key_hash = Column(String, nullable=False, unique=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    last_used_at = Column(DateTime, nullable=True)
    expires_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="api_keys")

class UserEnvironmentPermission(TenantAwareBase):
    __tablename__ = "user_environment_permissions"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    environment_id = Column(Integer, ForeignKey("environments.id"), nullable=False, index=True)
    role = Column(Enum(EnvironmentRoleEnum), default=EnvironmentRoleEnum.VIEWER, nullable=False)

    user = relationship("User", back_populates="environment_permissions")
    environment = relationship("Environment")

class EncryptedJSON(TypeDecorator):
    """
    TypeDecorator that automatically encrypts sensitive passwords inside
    the connection_details JSON dictionary before saving, and decrypts on load.
    """
    impl = JSON
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if isinstance(value, dict):
            value_copy = dict(value)
            if "password" in value_copy and value_copy["password"]:
                value_copy["password"] = encrypt_credential(str(value_copy["password"]))
            return value_copy
        return value

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        if isinstance(value, dict):
            value_copy = dict(value)
            if "password" in value_copy and value_copy["password"]:
                value_copy["password"] = decrypt_credential(value_copy["password"])
            return value_copy
        return value

class EncryptedString(TypeDecorator):
    """
    TypeDecorator that automatically encrypts sensitive API keys/credentials
    before saving, and decrypts on load.
    """
    impl = String
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        return encrypt_credential(str(value))

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return decrypt_credential(value)

class DataConnection(TenantAwareBase):
    """
    Stores connection strings to user databases (Bronze/Silver/Gold).
    Credentials must be encrypted at the application level.
    """
    __tablename__ = "data_connections"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    db_type = Column(String, nullable=False) # postgres, snowflake, databricks
    connection_details = Column(EncryptedJSON, nullable=False)
    is_deleted = Column(Boolean, default=False, nullable=False)
    environment_id = Column(Integer, ForeignKey("environments.id", ondelete="SET NULL"), nullable=True, index=True)


    tenant = relationship("Tenant", back_populates="connections")

class DataDictionary(TenantAwareBase):
    """
    AI-generated (or manually curated) column-level documentation
    for tables reachable through a DataConnection.
    """
    __tablename__ = "data_dictionary"
    id = Column(Integer, primary_key=True, index=True)
    connection_id = Column(Integer, ForeignKey("data_connections.id"), nullable=False, index=True)
    table_name = Column(String, nullable=False, index=True)
    column_name = Column(String, nullable=False)
    description = Column(String, nullable=True)
    generated_by_ai = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class Pipeline(TenantAwareBase):
    """
    Represents an ETL Pipeline under test.
    """
    __tablename__ = "pipelines"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(String)
    source_conn_id = Column(Integer, ForeignKey("data_connections.id"))
    target_conn_id = Column(Integer, ForeignKey("data_connections.id"))
    source_table = Column(String, nullable=True)
    target_table = Column(String, nullable=True)
    key_columns = Column(JSON, nullable=True) # e.g. ["id"]
    compare_columns = Column(JSON, nullable=True) # e.g. ["amount", "total_amount"]
    status = Column(String, default="active")
    is_scheduled = Column(Boolean, default=False, nullable=False)
    schedule_interval = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = Column(String, nullable=True)
    
    # New additions for advanced pipelines
    validation_rules = Column(JSON, nullable=True) # list of rules
    alert_threshold_percent = Column(Float, default=0.0, nullable=False)
    parent_pipeline_id = Column(Integer, ForeignKey("pipelines.id", ondelete="SET NULL"), nullable=True)
    is_deleted = Column(Boolean, default=False, nullable=False)
    # Persisted pause state — survives container restarts
    is_paused = Column(Boolean, default=False, nullable=False)
    
    # Incremental / Delta Validation options
    is_incremental = Column(Boolean, default=False, nullable=False)
    watermark_column = Column(String, nullable=True)
    last_watermark_value = Column(String, nullable=True)

    # V8: Checksum-based fast comparison mode
    checksum_mode = Column(Boolean, default=False, nullable=False, server_default="0")
    folder = Column(String, nullable=True)
    
    # Phase 6 Additions
    contract_yaml = Column(Text, nullable=True)
    dead_letter_conn_id = Column(Integer, ForeignKey("data_connections.id", ondelete="SET NULL"), nullable=True)
    dead_letter_table = Column(String, nullable=True)

    # Phase 8: per-column format normalization rules applied before comparison
    # Structure: {"columns": {"col_name": {<rule>: <value>, ...}}, "global": {...}}
    format_config = Column(JSON, nullable=True)

    # Cached Run Metadata
    last_run_status = Column(String, nullable=True)
    last_run_at = Column(DateTime, nullable=True)

    # Private pipeline — only visible to owner; admins see all
    is_private = Column(Boolean, default=False, nullable=False, server_default="0")
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    environment_id = Column(Integer, ForeignKey("environments.id", ondelete="SET NULL"), nullable=True, index=True)

    tenant = relationship("Tenant", back_populates="pipelines")
    jobs = relationship("ValidationJob", back_populates="pipeline")

class ValidationJob(TenantAwareBase):
    """
    Represents a specific execution of a test suite.
    """
    __tablename__ = "validation_jobs"
    id = Column(Integer, primary_key=True, index=True)
    pipeline_id = Column(Integer, ForeignKey("pipelines.id"), index=True)
    status = Column(String, default="pending") # pending, running, failed, passed
    ai_root_cause_analysis = Column(String) # Populated by the Root Cause Agent
    started_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime)
    environment_id = Column(Integer, ForeignKey("environments.id", ondelete="SET NULL"), nullable=True, index=True)

    pipeline = relationship("Pipeline", back_populates="jobs")
    results = relationship("ValidationResult", back_populates="job", cascade="all, delete-orphan")
    insights = relationship("AIInsight", back_populates="job", cascade="all, delete-orphan")
    mismatch_samples = Column(JSON, nullable=True) # discrepancy previews
    progress_percent = Column(Integer, default=0, nullable=False)
    current_step = Column(String, nullable=True)
    estimated_duration_seconds = Column(Integer, nullable=True)
    step_log = Column(JSON, nullable=True)
    # Full mismatch export file paths (written during DuckDB full recon)
    export_not_in_target = Column(String, nullable=True)
    export_not_in_source = Column(String, nullable=True)
    export_value_mismatches = Column(String, nullable=True)

    @property
    def has_not_in_target_export(self) -> bool:
        return bool(self.export_not_in_target)

    @property
    def has_not_in_source_export(self) -> bool:
        return bool(self.export_not_in_source)

    @property
    def has_value_mismatch_export(self) -> bool:
        return bool(self.export_value_mismatches)

class ValidationResult(TenantAwareBase):
    """
    Detailed metrics and anomalies identified during execution.
    """
    __tablename__ = "validation_results"
    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("validation_jobs.id"), nullable=False, index=True)
    metric_name = Column(String, nullable=False) # e.g., 'row_count', 'schema_mismatch', 'data_diff'
    source_value = Column(String, nullable=True)
    target_value = Column(String, nullable=True)
    is_anomaly = Column(Boolean, default=False)

    job = relationship("ValidationJob", back_populates="results")

class AIInsight(TenantAwareBase):
    """
    AI-generated diagnosis and recommendations for execution failures.
    """
    __tablename__ = "ai_insights"
    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("validation_jobs.id"), nullable=False, index=True)
    insight_type = Column(String, nullable=False) # e.g., 'root_cause', 'recommendation'
    description = Column(String, nullable=False)
    recommended_action = Column(String, nullable=True)

    job = relationship("ValidationJob", back_populates="insights")

class NotificationChannel(TenantAwareBase):
    """
    Registry for alerting webhooks (Slack/Teams) and Email configurations per tenant.
    """
    __tablename__ = "notification_channels"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    channel_type = Column(String, nullable=False) # e.g. slack, teams, email
    destination = Column(String, nullable=False) # Webhook URL or Email address(es)
    is_active = Column(Boolean, default=True, nullable=False)
    cc_addresses = Column(JSON, nullable=True)
    bcc_addresses = Column(JSON, nullable=True)
    smtp_host = Column(String, nullable=True)
    smtp_port = Column(Integer, nullable=True)
    smtp_username = Column(String, nullable=True)
    smtp_password = Column(EncryptedString, nullable=True)
    smtp_use_tls = Column(Boolean, nullable=True)
    notify_on_severities = Column(JSON, nullable=True)   # e.g. ["error","warning","info"] — null = all
    pipeline_filter = Column(JSON, nullable=True)         # e.g. [1,2] — null = all
    last_ping_at = Column(DateTime, nullable=True)
    last_ping_status = Column(String, nullable=True)     # "success" | "error"

    # New additions for advanced features
    max_retries = Column(Integer, default=3, nullable=False)
    retry_delay_ms = Column(Integer, default=5000, nullable=False)
    payload_template = Column(Text, nullable=True)
    digest_mode = Column(String, default="instant", nullable=False) # "instant" | "hourly" | "daily"
    digest_buffer = Column(JSON, nullable=True) # list of alert dicts
    last_digest_sent_at = Column(DateTime, nullable=True)
    rate_limit_max = Column(Integer, nullable=True)
    rate_limit_window_hours = Column(Integer, nullable=True)
    rate_limit_tracker = Column(JSON, nullable=True) # list of iso-timestamps

    tenant = relationship("Tenant", back_populates="notification_channels")


class AlertFeed(TenantAwareBase):
    """
    Persistent log of dispatched alerts for multi-tenant monitoring.
    """
    __tablename__ = "alert_feeds"
    id = Column(Integer, primary_key=True, index=True)
    pipeline_name = Column(String, nullable=True)
    job_id = Column(Integer, nullable=True)
    severity = Column(String, default="error")
    status = Column(String, default="failed")
    channel_type = Column(String, default="slack")
    message = Column(String, nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    recipient_email = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    environment_id = Column(Integer, ForeignKey("environments.id", ondelete="SET NULL"), nullable=True, index=True)
    channel_id = Column(Integer, ForeignKey("notification_channels.id", ondelete="SET NULL"), nullable=True, index=True)

    tenant = relationship("Tenant", back_populates="alert_feeds")


class ScheduledReport(TenantAwareBase):
    """Weekly / daily pipeline health email digests."""
    __tablename__ = "scheduled_reports"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    frequency = Column(String, default="weekly", nullable=False)  # "daily" | "weekly"
    recipients = Column(JSON, nullable=False)                       # list of email strings
    is_active = Column(Boolean, default=True, nullable=False)
    include_failed_only = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    last_sent_at = Column(DateTime, nullable=True)
    next_send_at = Column(DateTime, nullable=True)
    environment_id = Column(Integer, ForeignKey("environments.id", ondelete="SET NULL"), nullable=True, index=True)

    tenant = relationship("Tenant")


class PipelineAuditLog(TenantAwareBase):
    """
    Registry for auditing modification changes inside pipeline assets.
    """
    __tablename__ = "pipeline_audit_logs"
    id = Column(Integer, primary_key=True, index=True)
    pipeline_id = Column(Integer, ForeignKey("pipelines.id", ondelete="CASCADE"), nullable=False, index=True)
    action = Column(String, nullable=False) # "create", "update", "delete"
    changed_by = Column(String, nullable=False) # user email
    changes = Column(JSON, nullable=True) # change diff packet
    created_at = Column(DateTime, default=datetime.utcnow)
    previous_hash = Column(String, nullable=True)
    entry_hash = Column(String, nullable=True)
 
    pipeline = relationship("Pipeline", backref="audit_logs")


class CustomAgent(TenantAwareBase):
    """
    Stores user-defined custom AI agents for validations or general assistance.
    """
    __tablename__ = "custom_agents"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    role = Column(String, nullable=False)
    goal = Column(String, nullable=False)
    backstory = Column(Text, nullable=False)
    llm_provider = Column(String, default="gemini", nullable=False) # gemini, openai, ollama, custom
    model_name = Column(String, nullable=True) # e.g. gemini-1.5-flash
    api_key = Column(EncryptedString, nullable=True)  # provider API key — never returned in responses
    custom_api_url = Column(String, nullable=True)   # endpoint URL when llm_provider == 'custom'
    custom_headers = Column(JSON, nullable=True)     # optional request headers {key: value}
    is_active = Column(Boolean, default=True, nullable=False)
    is_deployed = Column(Boolean, default=False, nullable=False)  # deployed = available in chat playground
    created_at = Column(DateTime, default=datetime.utcnow)

    tenant = relationship("Tenant")


class AcknowledgedAnomaly(TenantAwareBase):
    """
    Ignored / Acknowledged anomalies per pipeline to exclude them from future run failures.
    """
    __tablename__ = "acknowledged_anomalies"
    id = Column(Integer, primary_key=True, index=True)
    pipeline_id = Column(Integer, ForeignKey("pipelines.id", ondelete="CASCADE"), nullable=False, index=True)
    key_value = Column(String, nullable=False, index=True)
    column_name = Column(String, nullable=True) # None means dismiss all column anomalies for this key
    reason = Column(String, nullable=True)
    acknowledged_by = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    pipeline = relationship("Pipeline", backref="acknowledged_anomalies")


# Event listener for audit logs cryptographic hash chain (SEC4)
from sqlalchemy import event
import hashlib
import json

@event.listens_for(PipelineAuditLog, "before_insert")
def before_insert_audit_log(mapper, connection, target):
    # Retrieve the last audit entry hash
    # In SQLite/SQLAlchemy, connection.execute works directly
    query = "SELECT entry_hash FROM pipeline_audit_logs ORDER BY id DESC LIMIT 1"
    try:
        row = connection.execute(text(query)).fetchone()
        prev_hash = row[0] if row and row[0] else "0" * 64
    except Exception:
        # Table might be empty or query syntax error on different DB dialects
        prev_hash = "0" * 64
        
    target.previous_hash = prev_hash
    
    # Calculate self hash
    hasher = hashlib.sha256()
    hasher.update(str(target.pipeline_id).encode("utf-8"))
    hasher.update(str(target.action).encode("utf-8"))
    hasher.update(str(target.changed_by).encode("utf-8"))
    
    # Standardize JSON serialization
    changes_json = json.dumps(target.changes or {}, sort_keys=True)
    hasher.update(changes_json.encode("utf-8"))
    hasher.update(str(prev_hash).encode("utf-8"))
    
    target.entry_hash = hasher.hexdigest()

from sqlalchemy import text

def verify_audit_chain(db, pipeline_id: int) -> bool:
    """
    SEC4: Validates the cryptographic integrity of the audit logs for a pipeline.
    """
    logs = db.query(PipelineAuditLog).filter(PipelineAuditLog.pipeline_id == pipeline_id).order_by(PipelineAuditLog.id.asc()).all()
    prev_hash = "0" * 64
    for log in logs:
        if log.previous_hash != prev_hash:
            return False
            
        hasher = hashlib.sha256()
        hasher.update(str(log.pipeline_id).encode("utf-8"))
        hasher.update(str(log.action).encode("utf-8"))
        hasher.update(str(log.changed_by).encode("utf-8"))
        changes_json = json.dumps(log.changes or {}, sort_keys=True)
        hasher.update(changes_json.encode("utf-8"))
        hasher.update(str(prev_hash).encode("utf-8"))
        computed = hasher.hexdigest()
        
        if log.entry_hash != computed:
            return False
            
        prev_hash = log.entry_hash
    return True


class Incident(TenantAwareBase):
    """
    E13: Represents a detected anomaly incident, trackable by teams.
    """
    __tablename__ = "incidents"
    id = Column(Integer, primary_key=True, index=True)
    pipeline_id = Column(Integer, ForeignKey("pipelines.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("validation_jobs.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    status = Column(String, default="open", nullable=False) # open, investigating, resolved, false_positive
    severity = Column(String, default="critical", nullable=False) # critical, warning, info
    assigned_to = Column(String, nullable=True) # user email
    jira_ticket_id = Column(String, nullable=True)
    servicenow_ticket_id = Column(String, nullable=True)
    ticket_provider = Column(String, nullable=True)  # jira | azure_devops — provider of the real linked ticket
    ticket_url = Column(String, nullable=True)       # deep link to the real external ticket
    is_archived = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    ai_suggested_severity = Column(String, nullable=True)
    environment_id = Column(Integer, ForeignKey("environments.id", ondelete="SET NULL"), nullable=True, index=True)

    tenant = relationship("Tenant")
    pipeline = relationship("Pipeline")
    job = relationship("ValidationJob")


class TicketIntegration(TenantAwareBase):
    """
    E14 Phase 1: External ticketing integration (Jira / Azure DevOps) per tenant.
    When active, incidents are filed as real tickets and linked back via
    Incident.ticket_provider / jira_ticket_id / ticket_url.
    """
    __tablename__ = "ticket_integrations"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    provider = Column(String, nullable=False, default="jira")  # jira | azure_devops
    base_url = Column(String, nullable=False)                  # e.g. https://acme.atlassian.net or https://dev.azure.com/org
    project_key = Column(String, nullable=False)               # Jira project key or ADO project name
    email = Column(String, nullable=True)                      # Jira: account email used for Basic auth
    api_token = Column(EncryptedString, nullable=True)         # Jira API token / ADO PAT — encrypted at rest
    issue_type = Column(String, default="Bug", nullable=False) # Jira issue type / ADO work item type
    is_active = Column(Boolean, default=False, nullable=False)
    auto_create = Column(Boolean, default=False, nullable=False)  # file a real ticket automatically on incident creation
    # E14 Phase 2: bidirectional sync
    webhook_secret = Column(String, nullable=True, unique=True, index=True)  # path token for inbound webhooks
    status_mapping = Column(JSON, nullable=True)  # {"remote_to_local": {...}, "local_to_remote": {...}} — overrides defaults
    sync_status = Column(Boolean, default=True, nullable=False)     # push local status changes to the remote tracker
    sync_comments = Column(Boolean, default=True, nullable=False)   # mirror local comments to the remote tracker
    sync_assignee = Column(Boolean, default=True, nullable=False)   # mirror assignee changes both ways
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class FormatProfile(TenantAwareBase):
    """
    F14: Reusable named set of per-column format normalization rules.
    Users can save a profile (e.g. "European locale") and apply it to new pipelines.
    """
    __tablename__ = "format_profiles"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(String, nullable=True)
    # Same structure as Pipeline.format_config:
    # {"columns": {"col": {rule: value, ...}}, "global": {...}}
    config = Column(JSON, nullable=False, default=dict)

    tenant = relationship("Tenant", back_populates="format_profiles")


class TableObservabilityConfig(TenantAwareBase):
    """
    Data Observability configuration for row count anomaly detection on a specific table.
    """
    __tablename__ = "table_observability_configs"
    id = Column(Integer, primary_key=True, index=True)
    connection_id = Column(Integer, ForeignKey("data_connections.id", ondelete="CASCADE"), nullable=False, index=True)
    table_name = Column(String, nullable=False, index=True)
    enabled = Column(Boolean, default=False, nullable=False)
    expected_trend = Column(String, default="incremental", nullable=False) # 'incremental' or 'static'
    lookback_window = Column(String, default="yesterday", nullable=False) # 'yesterday', 'last_3_days', 'custom'
    lookback_custom_date = Column(DateTime, nullable=True)
    ignore_threshold = Column(Integer, default=30, nullable=False)
    
    # New trend validation fields
    trend_type = Column(String, default="daily", nullable=False) # 'daily', 'weekly', 'monthly'
    lookback_days = Column(Integer, default=7, nullable=False)
    max_drop_percent = Column(Float, default=20.0, nullable=False)
    max_increase_percent = Column(Float, nullable=True)
    email_recipients = Column(JSON, nullable=True) # list of emails to alert

    # Scheduling fields
    schedule_cron = Column(String, nullable=True)       # cron expression e.g. "0 9 * * *"
    schedule_enabled = Column(Boolean, default=False, nullable=False)
    next_run_at = Column(DateTime, nullable=True)
    last_run_at = Column(DateTime, nullable=True)

    connection = relationship("DataConnection")


class ConnectionSchemaObservabilityConfig(TenantAwareBase):
    """
    Observability configuration for schema drift detection on a specific connection over time.
    """
    __tablename__ = "connection_schema_observability_configs"
    id = Column(Integer, primary_key=True, index=True)
    connection_id = Column(Integer, ForeignKey("data_connections.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    enabled = Column(Boolean, default=False, nullable=False)
    
    # Alert notifications config
    email_recipients = Column(JSON, nullable=True)
    
    # Scheduling fields
    schedule_cron = Column(String, default="0 9 * * *", nullable=True)
    schedule_enabled = Column(Boolean, default=False, nullable=False)
    next_run_at = Column(DateTime, nullable=True)
    last_run_at = Column(DateTime, nullable=True)

    connection = relationship("DataConnection")


class SchemaSnapshot(TenantAwareBase):
    """
    Historical snapshots of database connection schemas (tables, columns, types) to track temporal drift.
    """
    __tablename__ = "schema_snapshots"
    id = Column(Integer, primary_key=True, index=True)
    connection_id = Column(Integer, ForeignKey("data_connections.id", ondelete="CASCADE"), nullable=False, index=True)
    snapshot_data = Column(JSON, nullable=False) # JSON dict of schema layout
    captured_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    connection = relationship("DataConnection")


class TableRowCountLog(TenantAwareBase):
    """
    Historical log of table row counts for anomaly detection.
    """
    __tablename__ = "table_row_count_logs"
    id = Column(Integer, primary_key=True, index=True)
    connection_id = Column(Integer, ForeignKey("data_connections.id", ondelete="CASCADE"), nullable=False, index=True)
    table_name = Column(String, nullable=False, index=True)
    row_count = Column(Integer, nullable=False)
    measured_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)
    
    connection = relationship("DataConnection")


class LLMProviderConfig(TenantAwareBase):
    """
    Stores tenant LLM provider credentials and configurations.
    """
    __tablename__ = "llm_provider_configs"
    id = Column(Integer, primary_key=True, index=True)
    provider_key = Column(String, nullable=False, index=True) # e.g. openai, gemini, ollama, groq, mistral, custom
    enabled = Column(Boolean, default=False, nullable=False)
    api_key = Column(EncryptedString, nullable=True)
    model = Column(String, nullable=True)
    custom_url = Column(String, nullable=True)
    is_default = Column(Boolean, default=False, nullable=False)

    tenant = relationship("Tenant", back_populates="llm_provider_configs")


class AIApiUsageLog(Base):
    """Per-call log of every AI API invocation — provider, tokens, and estimated cost."""
    __tablename__ = "ai_api_usage_logs"
    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True)
    provider = Column(String, nullable=False, index=True)
    model = Column(String, nullable=True)
    call_type = Column(String, nullable=False, index=True)  # diagnose, chat, generate_test, validate_data, auto_document
    prompt_tokens = Column(Integer, nullable=False, default=0)
    completion_tokens = Column(Integer, nullable=False, default=0)
    total_tokens = Column(Integer, nullable=False, default=0)
    estimated_cost = Column(Float, nullable=False, default=0.0)
    job_id = Column(Integer, ForeignKey("validation_jobs.id", ondelete="SET NULL"), nullable=True, index=True)
    called_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)


class SupportTicket(TenantAwareBase):
    """
    Stores customer support tickets and issue descriptions.
    """
    __tablename__ = "support_tickets"
    id = Column(Integer, primary_key=True, index=True)
    subject = Column(String, nullable=False)
    severity = Column(String, nullable=False) # low, medium, high, critical
    description = Column(Text, nullable=False)
    diagnostics = Column(JSON, nullable=True)
    status = Column(String, default="Open", nullable=False) # Open, In Progress, Resolved
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    tenant = relationship("Tenant")


class ContactInquiry(Base):
    """
    Stores public contact form submissions (sales, support, general inquiries, partnerships, bug reports).
    """
    __tablename__ = "contact_inquiries"
    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(String, unique=True, index=True, nullable=False)
    full_name = Column(String, nullable=False)
    work_email = Column(String, nullable=False, index=True)
    company = Column(String, nullable=True)
    subject = Column(String, nullable=False, default="general") # general, sales, support, partnership, bug
    message = Column(Text, nullable=False)
    status = Column(String, default="Received", nullable=False) # Received, In Progress, Responded, Closed
    ip_address = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class FeedbackRequest(Base):
    """
    Stores customer product feedback, feature requests, and votes.
    """
    __tablename__ = "feedback_requests"
    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String, nullable=False) # e.g. "connections", "observability", "ai", "security"
    votes = Column(Integer, default=1, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    tenant = relationship("Tenant")


class GlossaryTerm(TenantAwareBase):
    """Business glossary — shared across the tenant (was localStorage-only in the UI)."""
    __tablename__ = "glossary_terms"
    id = Column(Integer, primary_key=True, index=True)
    term = Column(String, nullable=False)
    definition = Column(Text, nullable=False)
    category = Column(String, nullable=True)       # e.g. Finance, PII, Customer, Core
    owner = Column(String, nullable=True)          # email of the steward
    status = Column(String, default="approved")    # draft, approved, deprecated
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    tenant = relationship("Tenant")


class PiiTagOverride(TenantAwareBase):
    """Manual PII classification overrides per column — shared tenant-wide."""
    __tablename__ = "pii_tag_overrides"
    id = Column(Integer, primary_key=True, index=True)
    connection_id = Column(Integer, ForeignKey("data_connections.id", ondelete="CASCADE"), nullable=False, index=True)
    table_name = Column(String, nullable=False, index=True)
    column_name = Column(String, nullable=False)
    tag = Column(String, nullable=False)           # e.g. pii, sensitive, public
    updated_by = Column(String, nullable=True)     # email
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    tenant = relationship("Tenant")


class IncidentComment(TenantAwareBase):
    """Persistent incident discussion thread (was session-only React state)."""
    __tablename__ = "incident_comments"
    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    author_email = Column(String, nullable=False)
    body = Column(Text, nullable=False)
    mentions = Column(JSON, nullable=True)         # list of mentioned user emails
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    tenant = relationship("Tenant")


class IncidentActivity(TenantAwareBase):
    """Persistent incident activity timeline (status moves, assignments, comments)."""
    __tablename__ = "incident_activities"
    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    actor_email = Column(String, nullable=False)
    action = Column(String, nullable=False)        # commented, status_changed, assigned, created
    detail = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    tenant = relationship("Tenant")


class ChatSession(TenantAwareBase):
    """AI chat playground sessions — synced across devices (was localStorage-only)."""
    __tablename__ = "chat_sessions"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String, nullable=False, default="New chat")
    messages = Column(JSON, nullable=False, default=list)   # [{role, content, ts}, ...]
    is_shared = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    tenant = relationship("Tenant")
    user = relationship("User")


class GlobalAuditLog(TenantAwareBase):
    """Tenant-wide audit trail for destructive/security-relevant actions outside pipelines
    (user deletes, role changes, connection deletes). Pipelines keep their own hash-chained log."""
    __tablename__ = "global_audit_logs"
    id = Column(Integer, primary_key=True, index=True)
    entity_type = Column(String, nullable=False, index=True)   # user, connection, license, agent
    entity_id = Column(Integer, nullable=True)
    action = Column(String, nullable=False)                    # delete, role_change, deactivate, activate
    actor_email = Column(String, nullable=False)
    changes = Column(JSON, nullable=True)                      # {"before": ..., "after": ...}
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    tenant = relationship("Tenant")


class BIReportConfig(TenantAwareBase):
    """Configuration for validating a Business Intelligence (BI) report/dashboard against warehouse data."""
    __tablename__ = "bi_report_configs"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    bi_tool = Column(String, nullable=False, default="custom_api")  # tableau, powerbi, looker, metabase, custom_api, csv_export
    connection_id = Column(Integer, ForeignKey("data_connections.id"), nullable=True)  # warehouse connection
    warehouse_table_or_query = Column(Text, nullable=False)
    bi_endpoint_url = Column(String, nullable=True)
    bi_query_payload = Column(JSON, nullable=True)
    metrics_mapping = Column(JSON, nullable=False, default=dict)  # e.g. {"warehouse_col": "revenue", "bi_metric": "total_sales", "tolerance_pct": 1.0}
    dimension_cols = Column(JSON, nullable=True, default=list)  # e.g. ["date", "region"]
    enabled = Column(Boolean, default=True, nullable=False)
    schedule_cron = Column(String, nullable=True)
    last_run_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    tenant = relationship("Tenant")
    connection = relationship("DataConnection")
    results = relationship("BIValidationResult", back_populates="config", cascade="all, delete-orphan")


class BIValidationResult(TenantAwareBase):
    """Stores execution results of BI validation and data comparison runs."""
    __tablename__ = "bi_validation_results"
    id = Column(Integer, primary_key=True, index=True)
    config_id = Column(Integer, ForeignKey("bi_report_configs.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String, nullable=False, default="PASS")  # PASS, WARN, FAIL, ERROR
    total_metrics_compared = Column(Integer, default=0, nullable=False)
    passed_metrics = Column(Integer, default=0, nullable=False)
    failed_metrics = Column(Integer, default=0, nullable=False)
    max_variance_percent = Column(Float, default=0.0, nullable=False)
    summary = Column(Text, nullable=True)
    comparison_details = Column(JSON, nullable=False, default=dict)  # KPI card comparison & detailed point diffs
    executed_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    tenant = relationship("Tenant")
    config = relationship("BIReportConfig", back_populates="results")


class CdcConnector(TenantAwareBase):
    """CDC (Change Data Capture) connector configuration for real-time data replication."""
    __tablename__ = "cdc_connectors"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    source_connection_id = Column(Integer, ForeignKey("data_connections.id", ondelete="CASCADE"), nullable=False, index=True)
    target_connection_id = Column(Integer, ForeignKey("data_connections.id", ondelete="CASCADE"), nullable=True, index=True)
    connector_type = Column(String, nullable=False, default="debezium")  # debezium, kafka_connect, custom
    status = Column(String, default="created")  # created, running, paused, error, stopped
    
    # Debezium configuration
    database_host = Column(String, nullable=True)
    database_port = Column(Integer, nullable=True)
    database_user = Column(String, nullable=True)
    database_password = Column(EncryptedString, nullable=True)
    database_name = Column(String, nullable=True)
    database_server_name = Column(String, nullable=True)  # logical server name for Debezium
    
    # Table selection
    table_include_list = Column(JSON, nullable=True)  # e.g., ["public.users", "public.orders"]
    table_exclude_list = Column(JSON, nullable=True)
    column_include_list = Column(JSON, nullable=True)
    column_exclude_list = Column(JSON, nullable=True)
    
    # Kafka configuration
    kafka_bootstrap_servers = Column(String, nullable=True)
    kafka_topic_prefix = Column(String, nullable=True)
    kafka_schema_registry_url = Column(String, nullable=True)
    
    # Transformation / filtering
    transforms = Column(JSON, nullable=True)  # Debezium SMTs
    snapshot_mode = Column(String, default="initial")  # initial, never, schema_only
    
    # Monitoring
    last_checkpoint = Column(String, nullable=True)  # LSN/offset
    last_error = Column(Text, nullable=True)
    events_processed = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    started_at = Column(DateTime, nullable=True)
    stopped_at = Column(DateTime, nullable=True)
    
    tenant = relationship("Tenant")
    source_connection = relationship("DataConnection", foreign_keys=[source_connection_id])
    target_connection = relationship("DataConnection", foreign_keys=[target_connection_id])


class CdcOffset(TenantAwareBase):
    """Tracks CDC replication offsets for exactly-once processing."""
    __tablename__ = "cdc_offsets"
    id = Column(Integer, primary_key=True, index=True)
    connector_id = Column(Integer, ForeignKey("cdc_connectors.id", ondelete="CASCADE"), nullable=False, index=True)
    topic = Column(String, nullable=False, index=True)
    partition = Column(Integer, nullable=False, default=0)
    offset = Column(String, nullable=False)  # LSN, binlog position, or Kafka offset
    committed_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    
    connector = relationship("CdcConnector")


class SchemaRegistryEntry(TenantAwareBase):
    """Schema Registry for Avro/JSON Schema/Protobuf schemas with compatibility checking."""
    __tablename__ = "schema_registry_entries"
    id = Column(Integer, primary_key=True, index=True)
    subject = Column(String, nullable=False, index=True)  # e.g., "cdc.public.users-value"
    schema_type = Column(String, nullable=False, default="avro")  # avro, json_schema, protobuf
    schema_definition = Column(Text, nullable=False)  # JSON schema definition
    schema_hash = Column(String, nullable=False, index=True)  # SHA256 of schema for deduplication
    version = Column(Integer, nullable=False, default=1)
    compatibility_level = Column(String, default="BACKWARD")  # NONE, BACKWARD, FORWARD, FULL, BACKWARD_TRANSITIVE, FORWARD_TRANSITIVE, FULL_TRANSITIVE
    description = Column(Text, nullable=True)
    references = Column(JSON, nullable=True)  # Schema references
    is_deleted = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    created_by = Column(String, nullable=True)
    
    tenant = relationship("Tenant")


class DataContract(TenantAwareBase):
    """Versioned Data Contracts with schema registry integration and breaking change detection."""
    __tablename__ = "data_contracts"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    dataset_name = Column(String, nullable=False, index=True)  # table/topic name
    version = Column(Integer, nullable=False, default=1)
    
    # Contract definition (YAML/JSON)
    contract_definition = Column(JSON, nullable=False)  # Full contract with schema, SLA, ownership
    schema_registry_entry_id = Column(Integer, ForeignKey("schema_registry_entries.id", ondelete="SET NULL"), nullable=True)
    
    # Ownership & governance
    owner_email = Column(String, nullable=True)
    owner_team = Column(String, nullable=True)
    status = Column(String, default="draft")  # draft, active, deprecated, archived
    
    # SLA definitions
    freshness_sla_hours = Column(Integer, nullable=True)  # max hours before data considered stale
    quality_rules = Column(JSON, nullable=True)  # null checks, uniqueness, ranges, etc.
    breaking_change_policy = Column(String, default="BLOCK")  # BLOCK, WARN, ALLOW
    
    # Versioning
    parent_contract_id = Column(Integer, ForeignKey("data_contracts.id", ondelete="SET NULL"), nullable=True)
    changelog = Column(Text, nullable=True)
    
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    activated_at = Column(DateTime, nullable=True)
    deprecated_at = Column(DateTime, nullable=True)
    created_by = Column(String, nullable=True)
    
    tenant = relationship("Tenant")
    schema_entry = relationship("SchemaRegistryEntry")
    parent = relationship("DataContract", remote_side=[id], backref="versions")


class ReverseEtlSync(TenantAwareBase):
    """Reverse ETL configuration for syncing warehouse data back to operational systems."""
    __tablename__ = "reverse_etl_syncs"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    
    # Source (Warehouse)
    source_connection_id = Column(Integer, ForeignKey("data_connections.id", ondelete="CASCADE"), nullable=False, index=True)
    source_query = Column(Text, nullable=False)  # SQL query to extract data from warehouse
    source_schedule_cron = Column(String, nullable=True)  # e.g., "0 * * * *" for hourly
    
    # Destination (Operational System)
    destination_type = Column(String, nullable=False)  # salesforce, hubspot, braze, segment, api, database, s3
    destination_connection_id = Column(Integer, ForeignKey("data_connections.id", ondelete="SET NULL"), nullable=True, index=True)
    destination_config = Column(JSON, nullable=False)  # object mapping, field mapping, API config
    
    # Sync configuration
    sync_mode = Column(String, default="upsert")  # insert, upsert, update, delete
    primary_key_columns = Column(JSON, nullable=False, default=list)  # fields to match records
    cursor_field = Column(String, nullable=True)  # incremental sync field (updated_at)
    cursor_value = Column(String, nullable=True)  # last synced cursor value
    
    # Field mapping
    field_mapping = Column(JSON, nullable=False, default=dict)  # {"source_field": "dest_field"}
    transformation_sql = Column(Text, nullable=True)  # optional SQL to transform before sync
    
    # Scheduling & state
    enabled = Column(Boolean, default=True, nullable=False)
    status = Column(String, default="created")  # created, running, paused, error, disabled
    last_run_at = Column(DateTime, nullable=True)
    last_run_status = Column(String, nullable=True)  # success, failed, partial
    last_run_records = Column(Integer, default=0)
    last_error = Column(Text, nullable=True)
    next_run_at = Column(DateTime, nullable=True)
    
    # Rate limiting & batching
    batch_size = Column(Integer, default=1000)
    rate_limit_rps = Column(Integer, nullable=True)  # requests per second
    
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    created_by = Column(String, nullable=True)
    
    tenant = relationship("Tenant")
    source_connection = relationship("DataConnection", foreign_keys=[source_connection_id])
    destination_connection = relationship("DataConnection", foreign_keys=[destination_connection_id])


class ReverseEtlSyncLog(TenantAwareBase):
    """Execution logs for Reverse ETL syncs."""
    __tablename__ = "reverse_etl_sync_logs"
    id = Column(Integer, primary_key=True, index=True)
    sync_id = Column(Integer, ForeignKey("reverse_etl_syncs.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String, nullable=False)  # success, failed, partial
    records_processed = Column(Integer, default=0)
    records_succeeded = Column(Integer, default=0)
    records_failed = Column(Integer, default=0)
    error_details = Column(JSON, nullable=True)  # per-record errors
    started_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    cursor_value = Column(String, nullable=True)
    
    sync = relationship("ReverseEtlSync", backref="logs")


class OrchestrationWorkflow(TenantAwareBase):
    """Declarative, event-driven orchestration workflows (Dagster-style)."""
    __tablename__ = "orchestration_workflows"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    definition_yaml = Column(Text, nullable=False)  # Full workflow definition as YAML
    version = Column(Integer, default=1)
    status = Column(String, default="draft")  # draft, active, paused, archived
    
    # Scheduling
    schedule_cron = Column(String, nullable=True)
    is_event_driven = Column(Boolean, default=False)
    event_triggers = Column(JSON, nullable=True)  # [{"type": "cdc_change", "connector_id": 1, "tables": ["users"]}]
    
    # Execution config
    max_concurrent_runs = Column(Integer, default=1)
    timeout_seconds = Column(Integer, default=3600)
    retry_policy = Column(JSON, nullable=True)  # {"max_retries": 3, "backoff": "exponential"}
    
    # State
    last_run_at = Column(DateTime, nullable=True)
    last_run_status = Column(String, nullable=True)
    next_run_at = Column(DateTime, nullable=True)
    
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    created_by = Column(String, nullable=True)
    
    tenant = relationship("Tenant")


class OrchestrationRun(TenantAwareBase):
    """Execution instances of orchestration workflows."""
    __tablename__ = "orchestration_runs"
    id = Column(Integer, primary_key=True, index=True)
    workflow_id = Column(Integer, ForeignKey("orchestration_workflows.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String, default="pending")  # pending, running, success, failed, cancelled
    triggered_by = Column(String, nullable=True)  # schedule, event, manual, api
    trigger_payload = Column(JSON, nullable=True)
    
    # DAG execution state
    dag_state = Column(JSON, nullable=True)  # node statuses, outputs, errors
    current_node = Column(String, nullable=True)
    
    started_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    error_message = Column(Text, nullable=True)
    
    workflow = relationship("OrchestrationWorkflow", backref="runs")


class UserSession(TenantAwareBase):
    """Tracks active login sessions per user for the Session Management UI."""
    __tablename__ = "user_sessions"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_jti = Column(String, nullable=True, index=True)   # JWT jti claim for revocation
    user_agent = Column(String, nullable=True)               # full User-Agent string
    device = Column(String, nullable=True)                   # parsed: "Chrome v124 on Windows 11"
    ip_address = Column(String, nullable=True)               # client IP
    location = Column(String, nullable=True)                 # best-effort geo (city, country)
    is_current = Column(Boolean, default=False, nullable=False)
    is_revoked = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    last_active_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    user = relationship("User", backref="sessions")


class ReconciliationStrategy(TenantAwareBase):
    """
    Persistent reconciliation strategies generated by Dequa MCP v2.
    Supports versioning, schema hash verification, human approval history, and rollback.
    """
    __tablename__ = "reconciliation_strategies"
    id = Column(String(64), primary_key=True, index=True)  # e.g. "strat_a1b2c3d4"
    source_conn_id = Column(Integer, ForeignKey("data_connections.id", ondelete="CASCADE"), nullable=False, index=True)
    target_conn_id = Column(Integer, ForeignKey("data_connections.id", ondelete="CASCADE"), nullable=False, index=True)
    source_table = Column(String, nullable=False, index=True)
    target_table = Column(String, nullable=False, index=True)
    created_by = Column(String, nullable=True)  # user_id or username
    approved_by = Column(String, nullable=True)  # approver user_id or username
    status = Column(String(32), default="PENDING_APPROVAL", nullable=False, index=True)  # PENDING_APPROVAL, SIMULATED, APPROVED, REJECTED, EXECUTED
    strategy_json = Column(JSON, nullable=False)  # Full strategy: mappings, direct_matches, keys, format_config
    confidence_report = Column(JSON, nullable=True)  # AUTO_ACCEPT, REVIEW_REQUIRED, UNMAPPED with explanations
    schema_hash = Column(String(64), nullable=False, index=True)  # SHA-256 of canonical source & target schemas
    version = Column(Integer, default=1, nullable=False)
    expires_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    source_connection = relationship("DataConnection", foreign_keys=[source_conn_id])
    target_connection = relationship("DataConnection", foreign_keys=[target_conn_id])


class StrategyEvent(TenantAwareBase):
    """
    Audit trail event log for reconciliation strategy lifecycle events.
    Tracks: CREATED, UPDATED, SIMULATED, APPROVED, REJECTED, EXECUTED, FAILED, ROLLED_BACK.
    """
    __tablename__ = "strategy_events"
    id = Column(String(64), primary_key=True, index=True)
    strategy_id = Column(String(64), ForeignKey("reconciliation_strategies.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    event_type = Column(String(32), nullable=False, index=True)  # CREATED, UPDATED, SIMULATED, APPROVED, REJECTED, EXECUTED, FAILED, ROLLED_BACK
    event_timestamp = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)
    details_json = Column(JSON, nullable=True)

    strategy = relationship("ReconciliationStrategy", backref="events")


class PilotFeedback(TenantAwareBase):
    """
    DEQ-502: Captures real-time in-app friction, feature requests, bug reports, and NPS ratings.
    """
    __tablename__ = "pilot_feedbacks"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=True)
    user_role = Column(String(64), nullable=True)  # data_engineer, qa_tester, sre, analyst, executive
    hub = Column(String(64), nullable=False, index=True)
    page = Column(String(64), nullable=False, index=True)
    rating = Column(Integer, nullable=False)  # 1 to 5
    nps_score = Column(Integer, nullable=True)  # 0 to 10
    feedback_type = Column(String(64), nullable=False, index=True)  # confusing_ui, slow_workflow, missing_feature, bug, ai_quality, performance, suggestion
    comment = Column(Text, nullable=False)
    environment = Column(String(32), default="production", nullable=False)
    browser_info = Column(JSON, nullable=True)
    status = Column(String(32), default="new", nullable=False, index=True)  # new, reviewed, actioned, archived
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    tenant = relationship("Tenant")


class PilotCustomer(TenantAwareBase):
    """
    DEQ-505: Tracks design partners and pilot customers in the First Customer Program.
    Monitors 5 core activation milestones, NPS, risk levels, and onboarding timelines.
    """
    __tablename__ = "pilot_customers"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(128), nullable=False)
    industry = Column(String(64), nullable=False)  # FinTech, Healthcare Analytics, E-commerce, Mid-size SaaS, Data Consulting
    cloud_platform = Column(String(64), nullable=False)  # Snowflake, Databricks, BigQuery, PostgreSQL
    team_size = Column(Integer, default=10, nullable=False)
    primary_contact_email = Column(String(128), nullable=False)
    status = Column(String(32), default="ONBOARDING", nullable=False, index=True)  # INVITED, ONBOARDING, ACTIVE, AT_RISK, CONVERTED
    activation_pct = Column(Integer, default=20, nullable=False)
    milestone_connection = Column(Boolean, default=False, nullable=False)
    milestone_pipeline = Column(Boolean, default=False, nullable=False)
    milestone_contract = Column(Boolean, default=False, nullable=False)
    milestone_incident = Column(Boolean, default=False, nullable=False)
    milestone_trust_report = Column(Boolean, default=False, nullable=False)
    nps_score = Column(Integer, nullable=True)  # 0 to 10
    risk_level = Column(String(16), default="LOW", nullable=False)  # LOW, MEDIUM, HIGH
    pilot_start_date = Column(DateTime, default=datetime.utcnow, nullable=False)
    pilot_end_date = Column(DateTime, nullable=True)
    last_active_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    tenant = relationship("Tenant")


class CustomerHealthTelemetry(TenantAwareBase):
    """
    DEQ-506: Real-time Customer Health Score & Account Telemetry for Design Partners.
    Implements 7-factor health score (0-100), churn risk detection, and expansion potential.
    """
    __tablename__ = "customer_health_telemetry"
    id = Column(Integer, primary_key=True, index=True)
    pilot_customer_id = Column(Integer, ForeignKey("pilot_customers.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    health_score = Column(Float, default=100.0, nullable=False)
    health_status = Column(String(16), default="HEALTHY", nullable=False)  # HEALTHY, ATTENTION, AT_RISK

    # 7-factor component scores
    login_score = Column(Float, default=20.0, nullable=False)          # max 20 (20%)
    pipeline_score = Column(Float, default=20.0, nullable=False)       # max 20 (20%)
    validation_score = Column(Float, default=20.0, nullable=False)     # max 20 (20%)
    ai_score = Column(Float, default=10.0, nullable=False)             # max 10 (10%)
    incident_score = Column(Float, default=10.0, nullable=False)       # max 10 (10%)
    contract_score = Column(Float, default=10.0, nullable=False)       # max 10 (10%)
    engagement_score = Column(Float, default=10.0, nullable=False)     # max 10 (10%)

    # Risk & Expansion
    churn_risk_level = Column(String(16), default="LOW", nullable=False)  # LOW, MEDIUM, HIGH
    churn_risk_factors = Column(JSON, default=list, nullable=False)       # List of detected risk flags
    conversion_probability_pct = Column(Integer, default=85, nullable=False)
    expansion_potential = Column(String(16), default="HIGH", nullable=False)  # LOW, MEDIUM, HIGH, VERY_HIGH
    estimated_expansion_arr = Column(Integer, default=36000, nullable=False)
    recommended_intervention = Column(Text, nullable=False)

    # Telemetry metrics (7d & 30d counters)
    active_users_7d = Column(Integer, default=5, nullable=False)
    pipelines_active = Column(Integer, default=8, nullable=False)
    validations_7d = Column(Integer, default=45, nullable=False)
    ai_interactions_7d = Column(Integer, default=18, nullable=False)
    incidents_resolved_7d = Column(Integer, default=2, nullable=False)
    contracts_active = Column(Integer, default=2, nullable=False)
    days_since_last_login = Column(Integer, default=0, nullable=False)
    usage_trend_pct = Column(Float, default=12.5, nullable=False)  # week-over-week %

    last_calculated_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    pilot_customer = relationship("PilotCustomer", backref="health_telemetry")


class CustomerInterventionLog(TenantAwareBase):
    """
    DEQ-506: Audit log for proactive Customer Success interventions and outreaches.
    """
    __tablename__ = "customer_intervention_logs"
    id = Column(Integer, primary_key=True, index=True)
    pilot_customer_id = Column(Integer, ForeignKey("pilot_customers.id", ondelete="CASCADE"), nullable=False, index=True)
    intervention_type = Column(String(64), nullable=False)  # CTO_OUTREACH, ARCHITECTURE_PAIRING, CONTRACT_WORKSHOP, TRUST_REVIEW
    severity = Column(String(16), default="P2", nullable=False)  # P1, P2, P3
    status = Column(String(32), default="DISPATCHED", nullable=False)  # DISPATCHED, SCHEDULED, COMPLETED, CANCELLED
    notes = Column(Text, nullable=True)
    assigned_owner = Column(String(128), default="CTO Office", nullable=False)
    logged_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    pilot_customer = relationship("PilotCustomer", backref="interventions")



