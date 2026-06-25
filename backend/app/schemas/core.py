from pydantic import BaseModel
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
    class Config:
        from_attributes = True

class QueryRunnerRequest(BaseModel):
    query: str

# --- Pipeline Schemas ---
class PipelineBase(BaseModel):
    name: str
    description: Optional[str] = None
    source_conn_id: int
    target_conn_id: int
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
    results: Optional[list[ValidationResultResponse]] = []
    mismatch_samples: Optional[List[Dict[str, Any]]] = None
    progress_percent: Optional[int] = 0
    current_step: Optional[str] = None
    estimated_duration_seconds: Optional[int] = None
    step_log: Optional[List[Dict[str, Any]]] = None
    has_not_in_target_export: Optional[bool] = False
    has_not_in_source_export: Optional[bool] = False
    has_value_mismatch_export: Optional[bool] = False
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
    name: str
    description: Optional[str] = None
    source_conn_id: int
    target_conn_id: int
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
    ai_suggested_severity: Optional[str] = None

class IncidentCreate(IncidentBase):
    tenant_id: int

class IncidentUpdate(BaseModel):
    status: Optional[str] = None
    severity: Optional[str] = None
    assigned_to: Optional[str] = None
    jira_ticket_id: Optional[str] = None
    servicenow_ticket_id: Optional[str] = None
    ai_suggested_severity: Optional[str] = None

class IncidentResponse(IncidentBase):
    id: int
    tenant_id: int
    is_archived: bool = False
    created_at: datetime
    updated_at: datetime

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
