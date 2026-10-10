from pydantic import BaseModel, Field, model_validator, field_validator
from typing import Generic, Optional, Dict, Any, List, TypeVar
from datetime import datetime

T = TypeVar("T")


class PaginatedResponse(BaseModel, Generic[T]):
    """Standard paginated envelope returned by all list endpoints."""
    total: int
    items: List[T]

    class Config:
        from_attributes = True

# --- Tenant Schemas ---
class TenantBase(BaseModel):
    name: str
    subscription_tier: Optional[str] = "free"

class TenantCreate(TenantBase):
    pass

class TenantResponse(TenantBase):
    id: int
    created_at: datetime
    class Config:
        from_attributes = True

# --- Connection Schemas ---
class DataConnectionBase(BaseModel):
    name: str
    db_type: str # e.g., oracle, snowflake, sftp, blob_storage, bigquery
    connection_details: Dict[str, Any]

class DataConnectionCreate(DataConnectionBase):
    tenant_id: int

class DataConnectionUpdate(BaseModel):
    name: Optional[str] = None
    db_type: Optional[str] = None
    connection_details: Optional[Dict[str, Any]] = None

class DataConnectionResponse(DataConnectionBase):
    id: int
    tenant_id: int
    is_deleted: Optional[bool] = False
    environment_id: Optional[int] = None
    class Config:
        from_attributes = True


# --- Environment Schemas ---
class EnvironmentBase(BaseModel):
    name: str
    label: str
    color: Optional[str] = "blue"
    description: Optional[str] = None
    is_prod: Optional[bool] = False
    is_default: Optional[bool] = False

class EnvironmentCreate(EnvironmentBase):
    pass

class EnvironmentUpdate(BaseModel):
    label: Optional[str] = None
    color: Optional[str] = None
    description: Optional[str] = None
    is_prod: Optional[bool] = None
    is_default: Optional[bool] = None

class EnvironmentResponse(EnvironmentBase):
    id: int
    tenant_id: int
    created_at: Optional[datetime] = None
    class Config:
        from_attributes = True

class QueryRunnerRequest(BaseModel):
    query: str

def _validate_custom_sql_rules(v: Optional[List[Dict[str, Any]]]) -> Optional[List[Dict[str, Any]]]:
    if not v:
        return v
    import re
    for rule in v:
        if rule.get("rule") == "custom_sql":
            sql = rule.get("sql", "").strip()
            if sql:
                sql_upper = sql.upper()
                # 1. Reject multiple statements separated by semicolon
                if ";" in sql:
                    parts = [p.strip() for p in sql.split(";") if p.strip()]
                    if len(parts) > 1:
                        raise ValueError("Multiple SQL statements in custom assertions are not allowed.")
                # 2. Reject write operations or schema modifications
                dangerous_keywords = ["INSERT", "UPDATE", "DELETE", "DROP", "ALTER", "TRUNCATE", "CREATE", "GRANT", "REVOKE"]
                for keyword in dangerous_keywords:
                    if re.search(r"\b" + keyword + r"\b", sql_upper):
                        raise ValueError(f"Dangerous SQL keyword '{keyword}' is not allowed in custom assertions.")
                # 3. Must be a read-only query starting with SELECT or WITH
                if not (sql_upper.startswith("SELECT") or sql_upper.startswith("WITH")):
                    raise ValueError("Custom SQL assertion query must be a SELECT or WITH statement.")
    return v

# --- Pipeline Schemas ---
class PipelineBase(BaseModel):
    name: str
    description: Optional[str] = None
    source_conn_id: int
    target_conn_id: Optional[int] = None
    source_table: Optional[str] = None
    target_table: Optional[str] = None
    key_columns: Optional[list] = None
    compare_columns: Optional[list] = None
    is_scheduled: Optional[bool] = False
    schedule_interval: Optional[str] = None
    validation_rules: Optional[List[Dict[str, Any]]] = None
    alert_threshold_percent: Optional[float] = 0.0
    parent_pipeline_id: Optional[int] = None
    is_incremental: Optional[bool] = False
    watermark_column: Optional[str] = None
    last_watermark_value: Optional[str] = None
    checksum_mode: Optional[bool] = False
    folder: Optional[str] = None
    contract_yaml: Optional[str] = None
    dead_letter_conn_id: Optional[int] = None
    dead_letter_table: Optional[str] = None
    # Phase 8: per-column format normalization rules
    format_config: Optional[Dict[str, Any]] = None
    # Private visibility
    is_private: Optional[bool] = False

    @field_validator("validation_rules")
    @classmethod
    def validate_rules_sql(cls, v):
        return _validate_custom_sql_rules(v)

class PipelineCreate(PipelineBase):
    tenant_id: int

class PipelineUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    source_conn_id: Optional[int] = None
    target_conn_id: Optional[int] = None
    source_table: Optional[str] = None
    target_table: Optional[str] = None
    key_columns: Optional[list] = None
    compare_columns: Optional[list] = None
    status: Optional[str] = None
    is_scheduled: Optional[bool] = None
    schedule_interval: Optional[str] = None
    validation_rules: Optional[List[Dict[str, Any]]] = None
    alert_threshold_percent: Optional[float] = None
    parent_pipeline_id: Optional[int] = None
    is_incremental: Optional[bool] = None
    watermark_column: Optional[str] = None
    last_watermark_value: Optional[str] = None
    checksum_mode: Optional[bool] = None
    folder: Optional[str] = None
    contract_yaml: Optional[str] = None
    dead_letter_conn_id: Optional[int] = None
    dead_letter_table: Optional[str] = None
    format_config: Optional[Dict[str, Any]] = None
    is_private: Optional[bool] = None

    @field_validator("validation_rules")
    @classmethod
    def validate_rules_sql(cls, v):
        return _validate_custom_sql_rules(v)

class PipelineResponse(PipelineBase):
    id: int
    tenant_id: int
    status: str
    is_deleted: Optional[bool] = False
    is_paused: Optional[bool] = False   # persisted pause state
    is_private: Optional[bool] = False
    owner_user_id: Optional[int] = None
    last_run_status: Optional[str] = None
    last_run_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    created_by: Optional[str] = None
    environment_id: Optional[int] = None
    class Config:
        from_attributes = True

# --- AI & Validation Metrics Schemas ---
class ValidationResultBase(BaseModel):
    job_id: int
    metric_name: str
    source_value: Optional[str] = None
    target_value: Optional[str] = None
    is_anomaly: bool = False

class ValidationResultCreate(ValidationResultBase):
    tenant_id: int

class ValidationResultResponse(ValidationResultBase):
    id: int
    tenant_id: int
    class Config:
        from_attributes = True

class ValidationDiagnosticsGroup(BaseModel):
    type: str
    label: str
    has_anomaly: bool
    results: List[ValidationResultResponse]

def _group_results_by_type(results: List[ValidationResultResponse]) -> List[ValidationDiagnosticsGroup]:
    buckets: Dict[str, Dict] = {
        "schema":           {"label": "Schema Validation",    "results": []},
        "row_count":        {"label": "Row Count",            "results": []},
        "row_reconciliation": {"label": "Row Reconciliation", "results": []},
        "key_quality":      {"label": "Key Column Quality",   "results": []},
        "aggregation":      {"label": "Aggregation Rules",    "results": []},
        "data_quality":     {"label": "Data Quality Rules",   "results": []},
        "custom_sql":       {"label": "Custom SQL",           "results": []},
        "other":            {"label": "Other",                "results": []},
    }

    for r in results:
        name = r.metric_name
        if name.startswith("schema_"):
            bucket = "schema"
        elif name == "row_count" or name.startswith("row_count"):
            bucket = "row_count"
        elif name.startswith(("missing_in_target_", "orphan_in_target_", "value_mismatch_")):
            bucket = "row_reconciliation"
        elif "_key_" in name:
            bucket = "key_quality"
        elif name.startswith("agg_"):
            bucket = "aggregation"
        elif name.startswith("custom_sql_"):
            bucket = "custom_sql"
        elif "_col_" in name:
            bucket = "data_quality"
        else:
            bucket = "other"
        buckets[bucket]["results"].append(r)

    groups = []
    for type_key, data in buckets.items():
        if not data["results"]:
            continue
        groups.append(ValidationDiagnosticsGroup(
            type=type_key,
            label=data["label"],
            has_anomaly=any(r.is_anomaly for r in data["results"]),
            results=data["results"],
        ))
    return groups

# --- Validation Job Schemas ---
class ValidationJobBase(BaseModel):
    pipeline_id: Optional[int] = None
    status: Optional[str] = "pending"
    ai_root_cause_analysis: Optional[str] = None

class ValidationJobCreate(ValidationJobBase):
    tenant_id: int

class ValidationJobResponse(ValidationJobBase):
    id: int
    tenant_id: int
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    results: Optional[List[ValidationResultResponse]] = []
    diagnostics: Optional[List[ValidationDiagnosticsGroup]] = []
    mismatch_samples: Optional[List[Dict[str, Any]]] = None
    progress_percent: Optional[int] = 0
    current_step: Optional[str] = None
    estimated_duration_seconds: Optional[int] = None
    step_log: Optional[List[Dict[str, Any]]] = None
    has_not_in_target_export: Optional[bool] = False
    has_not_in_source_export: Optional[bool] = False
    has_value_mismatch_export: Optional[bool] = False
    environment_id: Optional[int] = None

    @model_validator(mode="after")
    def compute_diagnostics(self) -> "ValidationJobResponse":
        if self.results:
            self.diagnostics = _group_results_by_type(self.results)
        return self

    class Config:
        from_attributes = True

# --- Pipeline Audit Log Schemas ---
class PipelineAuditLogResponse(BaseModel):
    id: int
    pipeline_id: int
    tenant_id: int
    action: str
    changed_by: str
    changes: Optional[Dict[str, Any]] = None
    created_at: datetime
    class Config:
        from_attributes = True

class AIInsightBase(BaseModel):
    job_id: int
    insight_type: str
    description: str
    recommended_action: Optional[str] = None

class AIInsightCreate(AIInsightBase):
    tenant_id: int

class AIInsightResponse(AIInsightBase):
    id: int
    tenant_id: int
    class Config:
        from_attributes = True

# --- Data Dictionary Schemas ---
class DataDictionaryBase(BaseModel):
    connection_id: int
    table_name: str
    column_name: str
    description: Optional[str] = None
    generated_by_ai: Optional[bool] = False

class DataDictionaryCreate(DataDictionaryBase):
    tenant_id: int

class DataDictionaryResponse(DataDictionaryBase):
    id: int
    tenant_id: int
    created_at: datetime
    updated_at: datetime
    class Config:
        from_attributes = True

# --- User Schemas ---
class UserBase(BaseModel):
    email: str
    role: str = "viewer"
    is_active: bool = True

class UserCreate(UserBase):
    password: str
    tenant_id: int

class UserResponse(UserBase):
    id: int
    tenant_id: int
    created_at: datetime
    approval_requested_at: Optional[datetime] = None
    class Config:
        from_attributes = True

# --- Notification Channel Schemas ---
class NotificationChannelBase(BaseModel):
    name: str
    channel_type: str # slack, teams, email
    destination: str
    is_active: Optional[bool] = True
    cc_addresses: Optional[List[str]] = None
    bcc_addresses: Optional[List[str]] = None
    smtp_host: Optional[str] = None
    smtp_port: Optional[int] = None
    smtp_username: Optional[str] = None
    smtp_password: Optional[str] = None
    smtp_use_tls: Optional[bool] = None
    notify_on_severities: Optional[List[str]] = None
    pipeline_filter: Optional[List[int]] = None
    max_retries: Optional[int] = 3
    retry_delay_ms: Optional[int] = 5000
    payload_template: Optional[str] = None
    digest_mode: Optional[str] = "instant"
    digest_buffer: Optional[List[Dict[str, Any]]] = None
    last_digest_sent_at: Optional[datetime] = None
    rate_limit_max: Optional[int] = None
    rate_limit_window_hours: Optional[int] = None
    rate_limit_tracker: Optional[List[str]] = None

class NotificationChannelCreate(NotificationChannelBase):
    tenant_id: int

class NotificationChannelUpdate(BaseModel):
    name: Optional[str] = None
    channel_type: Optional[str] = None
    destination: Optional[str] = None
    is_active: Optional[bool] = None
    cc_addresses: Optional[List[str]] = None
    bcc_addresses: Optional[List[str]] = None
    smtp_host: Optional[str] = None
    smtp_port: Optional[int] = None
    smtp_username: Optional[str] = None
    smtp_password: Optional[str] = None
    smtp_use_tls: Optional[bool] = None
    notify_on_severities: Optional[List[str]] = None
    pipeline_filter: Optional[List[int]] = None
    max_retries: Optional[int] = None
    retry_delay_ms: Optional[int] = None
    payload_template: Optional[str] = None
    digest_mode: Optional[str] = None
    digest_buffer: Optional[List[Dict[str, Any]]] = None
    last_digest_sent_at: Optional[datetime] = None
    rate_limit_max: Optional[int] = None
    rate_limit_window_hours: Optional[int] = None
    rate_limit_tracker: Optional[List[str]] = None

class NotificationChannelResponse(NotificationChannelBase):
    id: int
    tenant_id: int
    last_ping_at: Optional[datetime] = None
    last_ping_status: Optional[str] = None
    class Config:
        from_attributes = True


class SmtpConfigUpdate(BaseModel):
    smtp_host: Optional[str] = None
    smtp_port: Optional[int] = None
    smtp_username: Optional[str] = None
    smtp_password: Optional[str] = None
    smtp_from_email: Optional[str] = None
    smtp_use_tls: Optional[bool] = None


class SmtpConfigResponse(BaseModel):
    smtp_host: str
    smtp_port: int
    smtp_username: str
    smtp_from_email: str
    smtp_use_tls: bool
    has_password: bool


# --- Alert Feed Schemas ---
class AlertFeedBase(BaseModel):
    pipeline_name: Optional[str] = None
    job_id: Optional[int] = None
    severity: str = "error"
    status: str = "failed"
    channel_type: str = "slack"
    channel_id: Optional[int] = None
    message: str
    is_read: Optional[bool] = False
    recipient_email: Optional[str] = None

class AlertFeedCreate(AlertFeedBase):
    tenant_id: int

class AlertFeedUpdate(BaseModel):
    is_read: Optional[bool] = None

class AlertFeedResponse(AlertFeedBase):
    id: int
    tenant_id: int
    created_at: datetime
    environment_id: Optional[int] = None
    class Config:
        from_attributes = True


# --- Custom Agent Schemas ---
class CustomAgentBase(BaseModel):
    name: str
    role: str
    goal: str
    backstory: str
    llm_provider: Optional[str] = "gemini"
    model_name: Optional[str] = None
    api_key: Optional[str] = None  # write-only — stored but never echoed back
    custom_api_url: Optional[str] = None      # required when llm_provider == 'custom'
    custom_headers: Optional[dict] = None     # optional extra headers for custom endpoints
    is_active: Optional[bool] = True

class CustomAgentCreate(CustomAgentBase):
    tenant_id: int

class CustomAgentUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    goal: Optional[str] = None
    backstory: Optional[str] = None
    llm_provider: Optional[str] = None
    model_name: Optional[str] = None
    api_key: Optional[str] = None  # pass empty string "" to clear the key
    custom_api_url: Optional[str] = None
    custom_headers: Optional[dict] = None
    is_active: Optional[bool] = None

class CustomAgentResponse(BaseModel):
    id: int
    tenant_id: int
    name: str
    role: str
    goal: str
    backstory: str
    llm_provider: Optional[str] = "gemini"
    model_name: Optional[str] = None
    custom_api_url: Optional[str] = None
    custom_headers: Optional[dict] = None
    is_active: Optional[bool] = True
    is_deployed: Optional[bool] = False  # deployed = surfaced in the chat playground
    has_api_key: bool = False  # true when an API key is stored; the key itself is never returned
    created_at: datetime
    class Config:
        from_attributes = True


class AcknowledgedAnomalyBase(BaseModel):
    key_value: str
    column_name: Optional[str] = None
    reason: Optional[str] = None

class AcknowledgedAnomalyCreate(AcknowledgedAnomalyBase):
    pass

class AcknowledgedAnomalyResponse(AcknowledgedAnomalyBase):
    id: int
    pipeline_id: int
    tenant_id: int
    acknowledged_by: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class SuggestMappingRequest(BaseModel):
    source_columns: List[str]
    target_columns: List[str]
    provider: Optional[str] = None

class SuggestedMappingPair(BaseModel):
    source: str
    target: str
    confidence: float
    is_key: bool
    reason: str

class SuggestMappingResponse(BaseModel):
    mappings: List[SuggestedMappingPair]


class NlpPipelineSuggestionRequest(BaseModel):
    prompt: str
    tenant_id: int
    provider: Optional[str] = None


class NlpPipelineSuggestionResponse(BaseModel):
    is_valid: Optional[bool] = True
    error: Optional[str] = None
    available_connections: Optional[List[str]] = None
    available_tables: Optional[List[str]] = None
    available_columns: Optional[List[str]] = None
    name: Optional[str] = None
    description: Optional[str] = None
    source_conn_id: Optional[int] = None
    target_conn_id: Optional[int] = None
    source_table: Optional[str] = None
    target_table: Optional[str] = None
    key_columns: Optional[List[str]] = None
    compare_columns: Optional[List[str]] = None
    is_scheduled: Optional[bool] = False
    schedule_interval: Optional[str] = None
    validation_rules: Optional[List[Dict[str, Any]]] = None
    is_incremental: Optional[bool] = False
    watermark_column: Optional[str] = None
    checksum_mode: Optional[bool] = False
    validation_mode: Optional[str] = "single"
    comparison_strategy: Optional[str] = None


# --- Incident Schemas ---
class IncidentBase(BaseModel):
    pipeline_id: int
    job_id: Optional[int] = None
    title: str
    description: str
    status: Optional[str] = "open"
    severity: Optional[str] = "critical"
    assigned_to: Optional[str] = None
    jira_ticket_id: Optional[str] = None
    servicenow_ticket_id: Optional[str] = None
    ticket_provider: Optional[str] = None
    ticket_url: Optional[str] = None
    ai_suggested_severity: Optional[str] = None

class IncidentCreate(IncidentBase):
    tenant_id: int

class IncidentUpdate(BaseModel):
    status: Optional[str] = None
    severity: Optional[str] = None
    assigned_to: Optional[str] = None
    jira_ticket_id: Optional[str] = None
    servicenow_ticket_id: Optional[str] = None
    ticket_provider: Optional[str] = None
    ticket_url: Optional[str] = None
    ai_suggested_severity: Optional[str] = None

class IncidentResponse(IncidentBase):
    id: int
    tenant_id: int
    is_archived: bool = False
    created_at: datetime
    updated_at: datetime
    environment_id: Optional[int] = None

    class Config:
        from_attributes = True


class PipelineStatusSummary(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    status: str
    last_run_status: Optional[str] = None
    last_run_at: Optional[datetime] = None

class StatusPageResponse(BaseModel):
    overall_status: str
    overall_score: float
    pipelines: List[PipelineStatusSummary]
    incidents: List[IncidentResponse]
    checked_at: datetime


# --- Ticket Integration Schemas (E14 Phase 1: Jira / Azure DevOps) ---
class TicketIntegrationBase(BaseModel):
    name: str
    provider: str  # jira | azure_devops
    base_url: str
    project_key: str
    email: Optional[str] = None
    api_token: Optional[str] = None  # write-only; never returned in responses
    issue_type: Optional[str] = "Bug"
    is_active: Optional[bool] = False
    auto_create: Optional[bool] = False
    status_mapping: Optional[Dict[str, Any]] = None  # {"remote_to_local": {...}, "local_to_remote": {...}}
    sync_status: Optional[bool] = True
    sync_comments: Optional[bool] = True
    sync_assignee: Optional[bool] = True

class TicketIntegrationCreate(TicketIntegrationBase):
    pass

class TicketIntegrationUpdate(BaseModel):
    name: Optional[str] = None
    provider: Optional[str] = None
    base_url: Optional[str] = None
    project_key: Optional[str] = None
    email: Optional[str] = None
    api_token: Optional[str] = None
    issue_type: Optional[str] = None
    is_active: Optional[bool] = None
    auto_create: Optional[bool] = None
    status_mapping: Optional[Dict[str, Any]] = None
    sync_status: Optional[bool] = None
    sync_comments: Optional[bool] = None
    sync_assignee: Optional[bool] = None

class TicketIntegrationResponse(BaseModel):
    id: int
    name: str
    provider: str
    base_url: str
    project_key: str
    email: Optional[str] = None
    issue_type: str
    is_active: bool
    auto_create: bool
    has_token: bool = False  # true if a credential is stored — token itself never leaves the API
    status_mapping: Optional[Dict[str, Any]] = None
    sync_status: bool = True
    sync_comments: bool = True
    sync_assignee: bool = True
    webhook_path: Optional[str] = None  # relative webhook URL to register in Jira / ADO (contains the secret)
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# --- Format Profile Schemas (Phase 8 F14) ---
class FormatProfileBase(BaseModel):
    name: str
    description: Optional[str] = None
    # Mirrors Pipeline.format_config structure:
    # {"columns": {"col": {rule: value, ...}}, "global": {...}}
    config: Dict[str, Any] = {}

class FormatProfileCreate(FormatProfileBase):
    tenant_id: int

class FormatProfileUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    config: Optional[Dict[str, Any]] = None

class FormatProfileResponse(FormatProfileBase):
    id: int
    tenant_id: int
    class Config:
        from_attributes = True


# --- Table Observability Schemas ---
class TableObservabilityConfigBase(BaseModel):
    connection_id: int
    table_name: str
    enabled: bool = False
    expected_trend: str = "incremental"
    lookback_window: str = "yesterday"
    lookback_custom_date: Optional[datetime] = None
    ignore_threshold: int = 30
    trend_type: str = "daily"
    lookback_days: int = 7
    max_drop_percent: float = 20.0
    max_increase_percent: Optional[float] = None
    email_recipients: Optional[List[str]] = None

class TableObservabilityConfigCreate(TableObservabilityConfigBase):
    pass

class TableObservabilityConfigBatchCreate(BaseModel):
    connection_id: int
    table_names: List[str]
    enabled: bool = False
    expected_trend: str = "incremental"
    lookback_window: str = "yesterday"
    lookback_custom_date: Optional[datetime] = None
    ignore_threshold: int = 30
    trend_type: str = "daily"
    lookback_days: int = 7
    max_drop_percent: float = 20.0
    max_increase_percent: Optional[float] = None
    email_recipients: Optional[List[str]] = None

class TableObservabilityConfigUpdate(BaseModel):
    enabled: Optional[bool] = None
    expected_trend: Optional[str] = None
    lookback_window: Optional[str] = None
    lookback_custom_date: Optional[datetime] = None
    ignore_threshold: Optional[int] = None
    trend_type: Optional[str] = None
    lookback_days: Optional[int] = None
    max_drop_percent: Optional[float] = None
    max_increase_percent: Optional[float] = None
    email_recipients: Optional[List[str]] = None
    schedule_cron: Optional[str] = None
    schedule_enabled: Optional[bool] = None
    next_run_at: Optional[datetime] = None
    last_run_at: Optional[datetime] = None

class TrendScheduleRequest(BaseModel):
    schedule_cron: str
    schedule_enabled: bool = True

class TableObservabilityConfigResponse(TableObservabilityConfigBase):
    id: int
    tenant_id: int
    schedule_cron: Optional[str] = None
    schedule_enabled: bool = False
    next_run_at: Optional[datetime] = None
    last_run_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class TableRowCountLogBase(BaseModel):
    connection_id: int
    table_name: str
    row_count: int
    measured_at: datetime

class TableRowCountLogResponse(TableRowCountLogBase):
    id: int
    tenant_id: int
    
    class Config:
        from_attributes = True


# --- LLM Provider Config Schemas ---
class LLMProviderConfigBase(BaseModel):
    provider_key: str
    enabled: bool = False
    api_key: Optional[str] = None
    model: Optional[str] = None
    custom_url: Optional[str] = None
    is_default: bool = False

class LLMProviderConfigCreate(LLMProviderConfigBase):
    pass

class LLMProviderConfigUpdate(BaseModel):
    enabled: Optional[bool] = None
    api_key: Optional[str] = None
    model: Optional[str] = None
    custom_url: Optional[str] = None
    is_default: Optional[bool] = None

class LLMProviderConfigResponse(BaseModel):
    provider_key: str
    enabled: bool
    model: Optional[str] = None
    custom_url: Optional[str] = None
    is_default: bool
    has_api_key: bool = False

    class Config:
        from_attributes = True


# --- Connection Schema Observability Config Schemas ---
class ConnectionSchemaObservabilityConfigBase(BaseModel):
    connection_id: int
    enabled: bool = False
    email_recipients: Optional[List[str]] = None
    schedule_cron: Optional[str] = "0 9 * * *"
    schedule_enabled: bool = False

class ConnectionSchemaObservabilityConfigCreate(ConnectionSchemaObservabilityConfigBase):
    pass

class ConnectionSchemaObservabilityConfigUpdate(BaseModel):
    enabled: Optional[bool] = None
    email_recipients: Optional[List[str]] = None
    schedule_cron: Optional[str] = None
    schedule_enabled: Optional[bool] = None

class ConnectionSchemaObservabilityConfigResponse(ConnectionSchemaObservabilityConfigBase):
    id: int
    tenant_id: int
    next_run_at: Optional[datetime] = None
    last_run_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class SchemaSnapshotBase(BaseModel):
    connection_id: int
    snapshot_data: dict
    captured_at: datetime

class SchemaSnapshotResponse(SchemaSnapshotBase):
    id: int
    tenant_id: int

    class Config:
        from_attributes = True


# --- User Session Schemas ---
class UserSessionResponse(BaseModel):
    id: int
    user_id: int
    email: str = ""
    device: Optional[str] = None
    ip_address: Optional[str] = None
    location: Optional[str] = None
    is_current: bool = False
    created_at: datetime
    last_active_at: datetime

    class Config:
        from_attributes = True


# --- AI Model Validation Schemas ---
class ModelEvalCase(BaseModel):
    id: str = Field(..., min_length=1, max_length=128)
    prompt: str = Field(..., min_length=1, max_length=8000)
    expected: str = Field(..., min_length=1, max_length=8000)
    rubric: Optional[str] = Field(default=None, min_length=1, max_length=4000)


class ModelEvalSpec(BaseModel):
    provider_key: str = Field(..., min_length=1, max_length=64)
    model: str = Field(..., min_length=1, max_length=256)
    custom_url: Optional[str] = Field(default=None, max_length=2048)


class ModelEvaluateRequest(BaseModel):
    provider_key: str = Field(..., min_length=1, max_length=64)
    model: str = Field(..., min_length=1, max_length=256)
    custom_url: Optional[str] = Field(default=None, max_length=2048)
    cases: Optional[List[ModelEvalCase]] = Field(default=None, max_length=100)


class ModelCompareRequest(BaseModel):
    models: List[ModelEvalSpec] = Field(..., min_length=2, max_length=10)
    cases: Optional[List[ModelEvalCase]] = Field(default=None, max_length=100)

    @model_validator(mode="after")
    def _ensure_distinct_models(self) -> "ModelCompareRequest":
        seen = set()
        for m in self.models:
            key = (m.provider_key.strip().lower(), m.model.strip())
            if key in seen:
                raise ValueError("Duplicate model in comparison set — each model must be unique")
            seen.add(key)
        return self


class ModelEvalSummaryMetrics(BaseModel):
    total_cases: int
    correct: int
    incorrect: int
    accuracy_percent: float
    avg_latency_ms: float
    cost_usd: float


class ModelEvalPerCaseResult(BaseModel):
    id: str
    prompt: str
    expected: str
    answer: str
    correct: bool
    reason: Optional[str] = None
    latency_ms: float
    tokens: int


class ModelEvaluateResponse(BaseModel):
    provider_key: str
    model: str
    custom_url: Optional[str] = None
    source: str = "mock"  # "live" | "mock" | "mixed"
    summary: ModelEvalSummaryMetrics
    per_case: List[ModelEvalPerCaseResult]


class ModelCompareMetrics(BaseModel):
    accuracy_percent: float
    avg_latency_ms: float
    cost_usd: float


class ModelCompareResultEntry(BaseModel):
    provider_key: str
    model: str
    metrics: ModelCompareMetrics


class ModelComparePerCaseResultItem(BaseModel):
    provider_key: str
    model: str
    answer: str
    correct: bool


class ModelCompareCaseResult(BaseModel):
    id: str
    prompt: str
    expected: str
    results: List[ModelComparePerCaseResultItem]


class ModelCompareRankingEntry(BaseModel):
    rank: int
    provider_key: str
    model: str
    accuracy_percent: float


class ModelCompareResponse(BaseModel):
    source: str = "mock"  # "live" | "mock" | "mixed"
    models: List[ModelCompareResultEntry]
    per_case: List[ModelCompareCaseResult]
    ranking: List[ModelCompareRankingEntry]


class ModelEvalConfiguredModel(BaseModel):
    provider_key: str
    model: str
    enabled: bool
    is_default: bool
    has_api_key: bool


class ModelEvalSummaryResponse(BaseModel):
    configured_models: List[ModelEvalConfiguredModel]
    configured_count: int
    last_run: Optional[Dict[str, Any]] = None
    evaluation_history: List[Dict[str, Any]] = []
