"""Baseline 20 SQLAlchemy model tables missing from earlier migrations (0001-0020)

Revision ID: 0021_baseline_missing_tables
Revises: 0020_add_strategy_events
Create Date: 2026-12-25

Deterministic, version-controlled DDL snapshot generated from app.database.models.
Does NOT import application models or call Base.metadata.create_all() at runtime.
Each table and index creation is guarded with inspector existence checks so
existing databases are never altered or overwritten.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '0021_baseline_missing_tables'
down_revision: Union[str, None] = '0020_add_strategy_events'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _existing_indexes(inspector, table_name: str) -> set[str]:
    return {idx['name'] for idx in inspector.get_indexes(table_name) if idx.get('name')}


def _ensure_index(inspector, index_name: str, table_name: str, columns: list[str], unique: bool = False) -> None:
    if index_name not in _existing_indexes(inspector, table_name):
        op.create_index(index_name, table_name, columns, unique=unique)


def _ensure_column(inspector, table_name: str, column: sa.Column) -> None:
    existing_cols = {c['name'] for c in inspector.get_columns(table_name)}
    if column.name not in existing_cols:
        op.add_column(table_name, column)


def _ensure_fk(
    inspector,
    constraint_name: str,
    source_table: str,
    referent_table: str,
    local_cols: list[str],
    remote_cols: list[str],
    ondelete: Union[str, None] = None,
) -> None:
    existing_fks = inspector.get_foreign_keys(source_table)
    for fk in existing_fks:
        if fk.get('name') == constraint_name:
            return
        if fk.get('referred_table') == referent_table and fk.get('constrained_columns') == local_cols:
            return
    op.create_foreign_key(constraint_name, source_table, referent_table, local_cols, remote_cols, ondelete=ondelete)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # --- ai_api_usage_logs ---
    if 'ai_api_usage_logs' not in existing_tables:
        op.create_table(
            'ai_api_usage_logs',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.Column('provider', sa.String(), nullable=False),
            sa.Column('model', sa.String(), nullable=True),
            sa.Column('call_type', sa.String(), nullable=False),
            sa.Column('prompt_tokens', sa.Integer(), nullable=False),
            sa.Column('completion_tokens', sa.Integer(), nullable=False),
            sa.Column('total_tokens', sa.Integer(), nullable=False),
            sa.Column('estimated_cost', sa.Float(), nullable=False),
            sa.Column('job_id', sa.Integer(), nullable=True),
            sa.Column('called_at', sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(['job_id'], ['validation_jobs.id'], ondelete='SET NULL'),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('ai_api_usage_logs')
    _ensure_index(inspector, 'ix_ai_api_usage_logs_call_type', 'ai_api_usage_logs', ['call_type'], unique=False)
    _ensure_index(inspector, 'ix_ai_api_usage_logs_called_at', 'ai_api_usage_logs', ['called_at'], unique=False)
    _ensure_index(inspector, 'ix_ai_api_usage_logs_id', 'ai_api_usage_logs', ['id'], unique=False)
    _ensure_index(inspector, 'ix_ai_api_usage_logs_job_id', 'ai_api_usage_logs', ['job_id'], unique=False)
    _ensure_index(inspector, 'ix_ai_api_usage_logs_provider', 'ai_api_usage_logs', ['provider'], unique=False)
    _ensure_index(inspector, 'ix_ai_api_usage_logs_tenant_id', 'ai_api_usage_logs', ['tenant_id'], unique=False)

    # --- bi_report_configs ---
    if 'bi_report_configs' not in existing_tables:
        op.create_table(
            'bi_report_configs',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('name', sa.String(), nullable=False),
            sa.Column('bi_tool', sa.String(), nullable=False),
            sa.Column('connection_id', sa.Integer(), nullable=True),
            sa.Column('warehouse_table_or_query', sa.Text(), nullable=False),
            sa.Column('bi_endpoint_url', sa.String(), nullable=True),
            sa.Column('bi_query_payload', sa.JSON(), nullable=True),
            sa.Column('metrics_mapping', sa.JSON(), nullable=False),
            sa.Column('dimension_cols', sa.JSON(), nullable=True),
            sa.Column('enabled', sa.Boolean(), nullable=False),
            sa.Column('schedule_cron', sa.String(), nullable=True),
            sa.Column('last_run_at', sa.DateTime(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['connection_id'], ['data_connections.id']),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('bi_report_configs')
    _ensure_index(inspector, 'ix_bi_report_configs_id', 'bi_report_configs', ['id'], unique=False)
    _ensure_index(inspector, 'ix_bi_report_configs_tenant_id', 'bi_report_configs', ['tenant_id'], unique=False)

    # --- chat_sessions ---
    if 'chat_sessions' not in existing_tables:
        op.create_table(
            'chat_sessions',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('user_id', sa.Integer(), nullable=False),
            sa.Column('title', sa.String(), nullable=False),
            sa.Column('messages', sa.JSON(), nullable=False),
            sa.Column('is_shared', sa.Boolean(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('chat_sessions')
    _ensure_index(inspector, 'ix_chat_sessions_id', 'chat_sessions', ['id'], unique=False)
    _ensure_index(inspector, 'ix_chat_sessions_tenant_id', 'chat_sessions', ['tenant_id'], unique=False)
    _ensure_index(inspector, 'ix_chat_sessions_user_id', 'chat_sessions', ['user_id'], unique=False)

    # --- connection_schema_observability_configs ---
    if 'connection_schema_observability_configs' not in existing_tables:
        op.create_table(
            'connection_schema_observability_configs',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('connection_id', sa.Integer(), nullable=False),
            sa.Column('enabled', sa.Boolean(), nullable=False),
            sa.Column('email_recipients', sa.JSON(), nullable=True),
            sa.Column('schedule_cron', sa.String(), nullable=True),
            sa.Column('schedule_enabled', sa.Boolean(), nullable=False),
            sa.Column('next_run_at', sa.DateTime(), nullable=True),
            sa.Column('last_run_at', sa.DateTime(), nullable=True),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['connection_id'], ['data_connections.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('connection_schema_observability_configs')
    _ensure_index(inspector, 'ix_connection_schema_observability_configs_connection_id', 'connection_schema_observability_configs', ['connection_id'], unique=True)
    _ensure_index(inspector, 'ix_connection_schema_observability_configs_id', 'connection_schema_observability_configs', ['id'], unique=False)
    _ensure_index(inspector, 'ix_connection_schema_observability_configs_tenant_id', 'connection_schema_observability_configs', ['tenant_id'], unique=False)

    # --- contact_inquiries ---
    if 'contact_inquiries' not in existing_tables:
        op.create_table(
            'contact_inquiries',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('ticket_id', sa.String(), nullable=False),
            sa.Column('full_name', sa.String(), nullable=False),
            sa.Column('work_email', sa.String(), nullable=False),
            sa.Column('company', sa.String(), nullable=True),
            sa.Column('subject', sa.String(), nullable=False),
            sa.Column('message', sa.Text(), nullable=False),
            sa.Column('status', sa.String(), nullable=False),
            sa.Column('ip_address', sa.String(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('contact_inquiries')
    _ensure_index(inspector, 'ix_contact_inquiries_id', 'contact_inquiries', ['id'], unique=False)
    _ensure_index(inspector, 'ix_contact_inquiries_ticket_id', 'contact_inquiries', ['ticket_id'], unique=True)
    _ensure_index(inspector, 'ix_contact_inquiries_work_email', 'contact_inquiries', ['work_email'], unique=False)

    # --- custom_agents ---
    if 'custom_agents' not in existing_tables:
        op.create_table(
            'custom_agents',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('name', sa.String(), nullable=False),
            sa.Column('role', sa.String(), nullable=False),
            sa.Column('goal', sa.String(), nullable=False),
            sa.Column('backstory', sa.Text(), nullable=False),
            sa.Column('llm_provider', sa.String(), nullable=False),
            sa.Column('model_name', sa.String(), nullable=True),
            sa.Column('api_key', sa.String(), nullable=True),
            sa.Column('custom_api_url', sa.String(), nullable=True),
            sa.Column('custom_headers', sa.JSON(), nullable=True),
            sa.Column('is_active', sa.Boolean(), nullable=False),
            sa.Column('is_deployed', sa.Boolean(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('custom_agents')
    _ensure_index(inspector, 'ix_custom_agents_id', 'custom_agents', ['id'], unique=False)
    _ensure_index(inspector, 'ix_custom_agents_tenant_id', 'custom_agents', ['tenant_id'], unique=False)

    # --- data_dictionary ---
    if 'data_dictionary' not in existing_tables:
        op.create_table(
            'data_dictionary',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('connection_id', sa.Integer(), nullable=False),
            sa.Column('table_name', sa.String(), nullable=False),
            sa.Column('column_name', sa.String(), nullable=False),
            sa.Column('description', sa.String(), nullable=True),
            sa.Column('generated_by_ai', sa.Boolean(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['connection_id'], ['data_connections.id']),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('data_dictionary')
    _ensure_index(inspector, 'ix_data_dictionary_connection_id', 'data_dictionary', ['connection_id'], unique=False)
    _ensure_index(inspector, 'ix_data_dictionary_id', 'data_dictionary', ['id'], unique=False)
    _ensure_index(inspector, 'ix_data_dictionary_table_name', 'data_dictionary', ['table_name'], unique=False)
    _ensure_index(inspector, 'ix_data_dictionary_tenant_id', 'data_dictionary', ['tenant_id'], unique=False)

    # --- feedback_requests ---
    if 'feedback_requests' not in existing_tables:
        op.create_table(
            'feedback_requests',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.Column('title', sa.String(), nullable=False),
            sa.Column('description', sa.Text(), nullable=False),
            sa.Column('category', sa.String(), nullable=False),
            sa.Column('votes', sa.Integer(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('feedback_requests')
    _ensure_index(inspector, 'ix_feedback_requests_id', 'feedback_requests', ['id'], unique=False)
    _ensure_index(inspector, 'ix_feedback_requests_tenant_id', 'feedback_requests', ['tenant_id'], unique=False)

    # --- global_audit_logs ---
    if 'global_audit_logs' not in existing_tables:
        op.create_table(
            'global_audit_logs',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('entity_type', sa.String(), nullable=False),
            sa.Column('entity_id', sa.Integer(), nullable=True),
            sa.Column('action', sa.String(), nullable=False),
            sa.Column('actor_email', sa.String(), nullable=False),
            sa.Column('changes', sa.JSON(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('global_audit_logs')
    _ensure_index(inspector, 'ix_global_audit_logs_created_at', 'global_audit_logs', ['created_at'], unique=False)
    _ensure_index(inspector, 'ix_global_audit_logs_entity_type', 'global_audit_logs', ['entity_type'], unique=False)
    _ensure_index(inspector, 'ix_global_audit_logs_id', 'global_audit_logs', ['id'], unique=False)
    _ensure_index(inspector, 'ix_global_audit_logs_tenant_id', 'global_audit_logs', ['tenant_id'], unique=False)

    # --- glossary_terms ---
    if 'glossary_terms' not in existing_tables:
        op.create_table(
            'glossary_terms',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('term', sa.String(), nullable=False),
            sa.Column('definition', sa.Text(), nullable=False),
            sa.Column('category', sa.String(), nullable=True),
            sa.Column('owner', sa.String(), nullable=True),
            sa.Column('status', sa.String(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('glossary_terms')
    _ensure_index(inspector, 'ix_glossary_terms_id', 'glossary_terms', ['id'], unique=False)
    _ensure_index(inspector, 'ix_glossary_terms_tenant_id', 'glossary_terms', ['tenant_id'], unique=False)

    # --- incident_activities ---
    if 'incident_activities' not in existing_tables:
        op.create_table(
            'incident_activities',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('incident_id', sa.Integer(), nullable=False),
            sa.Column('actor_email', sa.String(), nullable=False),
            sa.Column('action', sa.String(), nullable=False),
            sa.Column('detail', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['incident_id'], ['incidents.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('incident_activities')
    _ensure_index(inspector, 'ix_incident_activities_id', 'incident_activities', ['id'], unique=False)
    _ensure_index(inspector, 'ix_incident_activities_incident_id', 'incident_activities', ['incident_id'], unique=False)
    _ensure_index(inspector, 'ix_incident_activities_tenant_id', 'incident_activities', ['tenant_id'], unique=False)

    # --- incident_comments ---
    if 'incident_comments' not in existing_tables:
        op.create_table(
            'incident_comments',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('incident_id', sa.Integer(), nullable=False),
            sa.Column('author_email', sa.String(), nullable=False),
            sa.Column('body', sa.Text(), nullable=False),
            sa.Column('mentions', sa.JSON(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['incident_id'], ['incidents.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('incident_comments')
    _ensure_index(inspector, 'ix_incident_comments_id', 'incident_comments', ['id'], unique=False)
    _ensure_index(inspector, 'ix_incident_comments_incident_id', 'incident_comments', ['incident_id'], unique=False)
    _ensure_index(inspector, 'ix_incident_comments_tenant_id', 'incident_comments', ['tenant_id'], unique=False)

    # --- pii_tag_overrides ---
    if 'pii_tag_overrides' not in existing_tables:
        op.create_table(
            'pii_tag_overrides',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('connection_id', sa.Integer(), nullable=False),
            sa.Column('table_name', sa.String(), nullable=False),
            sa.Column('column_name', sa.String(), nullable=False),
            sa.Column('tag', sa.String(), nullable=False),
            sa.Column('updated_by', sa.String(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['connection_id'], ['data_connections.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('pii_tag_overrides')
    _ensure_index(inspector, 'ix_pii_tag_overrides_connection_id', 'pii_tag_overrides', ['connection_id'], unique=False)
    _ensure_index(inspector, 'ix_pii_tag_overrides_id', 'pii_tag_overrides', ['id'], unique=False)
    _ensure_index(inspector, 'ix_pii_tag_overrides_table_name', 'pii_tag_overrides', ['table_name'], unique=False)
    _ensure_index(inspector, 'ix_pii_tag_overrides_tenant_id', 'pii_tag_overrides', ['tenant_id'], unique=False)

    # --- pilot_customers ---
    if 'pilot_customers' not in existing_tables:
        op.create_table(
            'pilot_customers',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('name', sa.String(length=128), nullable=False),
            sa.Column('industry', sa.String(length=64), nullable=False),
            sa.Column('cloud_platform', sa.String(length=64), nullable=False),
            sa.Column('team_size', sa.Integer(), nullable=False),
            sa.Column('primary_contact_email', sa.String(length=128), nullable=False),
            sa.Column('status', sa.String(length=32), nullable=False),
            sa.Column('activation_pct', sa.Integer(), nullable=False),
            sa.Column('milestone_connection', sa.Boolean(), nullable=False),
            sa.Column('milestone_pipeline', sa.Boolean(), nullable=False),
            sa.Column('milestone_contract', sa.Boolean(), nullable=False),
            sa.Column('milestone_incident', sa.Boolean(), nullable=False),
            sa.Column('milestone_trust_report', sa.Boolean(), nullable=False),
            sa.Column('nps_score', sa.Integer(), nullable=True),
            sa.Column('risk_level', sa.String(length=16), nullable=False),
            sa.Column('pilot_start_date', sa.DateTime(), nullable=False),
            sa.Column('pilot_end_date', sa.DateTime(), nullable=True),
            sa.Column('last_active_at', sa.DateTime(), nullable=False),
            sa.Column('notes', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('pilot_customers')
    _ensure_index(inspector, 'ix_pilot_customers_id', 'pilot_customers', ['id'], unique=False)
    _ensure_index(inspector, 'ix_pilot_customers_status', 'pilot_customers', ['status'], unique=False)
    _ensure_index(inspector, 'ix_pilot_customers_tenant_id', 'pilot_customers', ['tenant_id'], unique=False)

    # --- pilot_feedbacks ---
    if 'pilot_feedbacks' not in existing_tables:
        op.create_table(
            'pilot_feedbacks',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('user_id', sa.Integer(), nullable=True),
            sa.Column('user_role', sa.String(length=64), nullable=True),
            sa.Column('hub', sa.String(length=64), nullable=False),
            sa.Column('page', sa.String(length=64), nullable=False),
            sa.Column('rating', sa.Integer(), nullable=False),
            sa.Column('nps_score', sa.Integer(), nullable=True),
            sa.Column('feedback_type', sa.String(length=64), nullable=False),
            sa.Column('comment', sa.Text(), nullable=False),
            sa.Column('environment', sa.String(length=32), nullable=False),
            sa.Column('browser_info', sa.JSON(), nullable=True),
            sa.Column('status', sa.String(length=32), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('pilot_feedbacks')
    _ensure_index(inspector, 'ix_pilot_feedbacks_feedback_type', 'pilot_feedbacks', ['feedback_type'], unique=False)
    _ensure_index(inspector, 'ix_pilot_feedbacks_hub', 'pilot_feedbacks', ['hub'], unique=False)
    _ensure_index(inspector, 'ix_pilot_feedbacks_id', 'pilot_feedbacks', ['id'], unique=False)
    _ensure_index(inspector, 'ix_pilot_feedbacks_page', 'pilot_feedbacks', ['page'], unique=False)
    _ensure_index(inspector, 'ix_pilot_feedbacks_status', 'pilot_feedbacks', ['status'], unique=False)
    _ensure_index(inspector, 'ix_pilot_feedbacks_tenant_id', 'pilot_feedbacks', ['tenant_id'], unique=False)

    # --- schema_snapshots ---
    if 'schema_snapshots' not in existing_tables:
        op.create_table(
            'schema_snapshots',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('connection_id', sa.Integer(), nullable=False),
            sa.Column('snapshot_data', sa.JSON(), nullable=False),
            sa.Column('captured_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['connection_id'], ['data_connections.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('schema_snapshots')
    _ensure_index(inspector, 'ix_schema_snapshots_connection_id', 'schema_snapshots', ['connection_id'], unique=False)
    _ensure_index(inspector, 'ix_schema_snapshots_id', 'schema_snapshots', ['id'], unique=False)
    _ensure_index(inspector, 'ix_schema_snapshots_tenant_id', 'schema_snapshots', ['tenant_id'], unique=False)

    # --- support_tickets ---
    if 'support_tickets' not in existing_tables:
        op.create_table(
            'support_tickets',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('subject', sa.String(), nullable=False),
            sa.Column('severity', sa.String(), nullable=False),
            sa.Column('description', sa.Text(), nullable=False),
            sa.Column('diagnostics', sa.JSON(), nullable=True),
            sa.Column('status', sa.String(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('support_tickets')
    _ensure_index(inspector, 'ix_support_tickets_id', 'support_tickets', ['id'], unique=False)
    _ensure_index(inspector, 'ix_support_tickets_tenant_id', 'support_tickets', ['tenant_id'], unique=False)

    # --- bi_validation_results ---
    if 'bi_validation_results' not in existing_tables:
        op.create_table(
            'bi_validation_results',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('config_id', sa.Integer(), nullable=False),
            sa.Column('status', sa.String(), nullable=False),
            sa.Column('total_metrics_compared', sa.Integer(), nullable=False),
            sa.Column('passed_metrics', sa.Integer(), nullable=False),
            sa.Column('failed_metrics', sa.Integer(), nullable=False),
            sa.Column('max_variance_percent', sa.Float(), nullable=False),
            sa.Column('summary', sa.Text(), nullable=True),
            sa.Column('comparison_details', sa.JSON(), nullable=False),
            sa.Column('executed_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['config_id'], ['bi_report_configs.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('bi_validation_results')
    _ensure_index(inspector, 'ix_bi_validation_results_config_id', 'bi_validation_results', ['config_id'], unique=False)
    _ensure_index(inspector, 'ix_bi_validation_results_id', 'bi_validation_results', ['id'], unique=False)
    _ensure_index(inspector, 'ix_bi_validation_results_tenant_id', 'bi_validation_results', ['tenant_id'], unique=False)

    # --- customer_health_telemetry ---
    if 'customer_health_telemetry' not in existing_tables:
        op.create_table(
            'customer_health_telemetry',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('pilot_customer_id', sa.Integer(), nullable=False),
            sa.Column('health_score', sa.Float(), nullable=False),
            sa.Column('health_status', sa.String(length=16), nullable=False),
            sa.Column('login_score', sa.Float(), nullable=False),
            sa.Column('pipeline_score', sa.Float(), nullable=False),
            sa.Column('validation_score', sa.Float(), nullable=False),
            sa.Column('ai_score', sa.Float(), nullable=False),
            sa.Column('incident_score', sa.Float(), nullable=False),
            sa.Column('contract_score', sa.Float(), nullable=False),
            sa.Column('engagement_score', sa.Float(), nullable=False),
            sa.Column('churn_risk_level', sa.String(length=16), nullable=False),
            sa.Column('churn_risk_factors', sa.JSON(), nullable=False),
            sa.Column('conversion_probability_pct', sa.Integer(), nullable=False),
            sa.Column('expansion_potential', sa.String(length=16), nullable=False),
            sa.Column('estimated_expansion_arr', sa.Integer(), nullable=False),
            sa.Column('recommended_intervention', sa.Text(), nullable=False),
            sa.Column('active_users_7d', sa.Integer(), nullable=False),
            sa.Column('pipelines_active', sa.Integer(), nullable=False),
            sa.Column('validations_7d', sa.Integer(), nullable=False),
            sa.Column('ai_interactions_7d', sa.Integer(), nullable=False),
            sa.Column('incidents_resolved_7d', sa.Integer(), nullable=False),
            sa.Column('contracts_active', sa.Integer(), nullable=False),
            sa.Column('days_since_last_login', sa.Integer(), nullable=False),
            sa.Column('usage_trend_pct', sa.Float(), nullable=False),
            sa.Column('last_calculated_at', sa.DateTime(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['pilot_customer_id'], ['pilot_customers.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('customer_health_telemetry')
    _ensure_index(inspector, 'ix_customer_health_telemetry_id', 'customer_health_telemetry', ['id'], unique=False)
    _ensure_index(inspector, 'ix_customer_health_telemetry_pilot_customer_id', 'customer_health_telemetry', ['pilot_customer_id'], unique=True)
    _ensure_index(inspector, 'ix_customer_health_telemetry_tenant_id', 'customer_health_telemetry', ['tenant_id'], unique=False)

    # --- customer_intervention_logs ---
    if 'customer_intervention_logs' not in existing_tables:
        op.create_table(
            'customer_intervention_logs',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('pilot_customer_id', sa.Integer(), nullable=False),
            sa.Column('intervention_type', sa.String(length=64), nullable=False),
            sa.Column('severity', sa.String(length=16), nullable=False),
            sa.Column('status', sa.String(length=32), nullable=False),
            sa.Column('notes', sa.Text(), nullable=True),
            sa.Column('assigned_owner', sa.String(length=128), nullable=False),
            sa.Column('logged_at', sa.DateTime(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['pilot_customer_id'], ['pilot_customers.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        existing_tables.add('customer_intervention_logs')
    _ensure_index(inspector, 'ix_customer_intervention_logs_id', 'customer_intervention_logs', ['id'], unique=False)
    _ensure_index(inspector, 'ix_customer_intervention_logs_pilot_customer_id', 'customer_intervention_logs', ['pilot_customer_id'], unique=False)
    _ensure_index(inspector, 'ix_customer_intervention_logs_tenant_id', 'customer_intervention_logs', ['tenant_id'], unique=False)

    # --- Reconcile 28 columns omitted by 0001-0020 on earlier tables ---
    # alert_feeds
    if 'alert_feeds' in existing_tables:
        _ensure_column(inspector, 'alert_feeds', sa.Column('recipient_email', sa.String(), nullable=True))

    # data_contracts
    if 'data_contracts' in existing_tables:
        _ensure_column(inspector, 'data_contracts', sa.Column('created_by', sa.String(), nullable=True))

    # pipeline_audit_logs
    if 'pipeline_audit_logs' in existing_tables:
        _ensure_column(inspector, 'pipeline_audit_logs', sa.Column('entry_hash', sa.String(), nullable=True))
        _ensure_column(inspector, 'pipeline_audit_logs', sa.Column('previous_hash', sa.String(), nullable=True))

    # pipelines
    if 'pipelines' in existing_tables:
        _ensure_column(inspector, 'pipelines', sa.Column('checksum_mode', sa.Boolean(), server_default=sa.text('false'), nullable=False))
        _ensure_column(inspector, 'pipelines', sa.Column('contract_yaml', sa.Text(), nullable=True))
        _ensure_column(inspector, 'pipelines', sa.Column('created_at', sa.DateTime(), nullable=True))
        _ensure_column(inspector, 'pipelines', sa.Column('created_by', sa.String(), nullable=True))
        _ensure_column(inspector, 'pipelines', sa.Column('dead_letter_conn_id', sa.Integer(), nullable=True))
        _ensure_column(inspector, 'pipelines', sa.Column('dead_letter_table', sa.String(), nullable=True))
        _ensure_column(inspector, 'pipelines', sa.Column('is_incremental', sa.Boolean(), server_default=sa.text('false'), nullable=False))
        _ensure_column(inspector, 'pipelines', sa.Column('is_paused', sa.Boolean(), server_default=sa.text('false'), nullable=False))
        _ensure_column(inspector, 'pipelines', sa.Column('is_private', sa.Boolean(), server_default=sa.text('false'), nullable=False))
        _ensure_column(inspector, 'pipelines', sa.Column('last_run_at', sa.DateTime(), nullable=True))
        _ensure_column(inspector, 'pipelines', sa.Column('last_run_status', sa.String(), nullable=True))
        _ensure_column(inspector, 'pipelines', sa.Column('last_watermark_value', sa.String(), nullable=True))
        _ensure_column(inspector, 'pipelines', sa.Column('owner_user_id', sa.Integer(), nullable=True))
        _ensure_column(inspector, 'pipelines', sa.Column('updated_at', sa.DateTime(), nullable=True))
        _ensure_column(inspector, 'pipelines', sa.Column('watermark_column', sa.String(), nullable=True))
        _ensure_fk(
            inspector,
            'fk_pipelines_dead_letter_conn_id_data_connections',
            'pipelines',
            'data_connections',
            ['dead_letter_conn_id'],
            ['id'],
            ondelete='SET NULL',
        )
        _ensure_fk(
            inspector,
            'fk_pipelines_owner_user_id_users',
            'pipelines',
            'users',
            ['owner_user_id'],
            ['id'],
            ondelete='SET NULL',
        )

    # tenants
    if 'tenants' in existing_tables:
        _ensure_column(inspector, 'tenants', sa.Column('ip_allowlist', sa.JSON(), nullable=True))

    # users
    if 'users' in existing_tables:
        _ensure_column(inspector, 'users', sa.Column('approval_requested_at', sa.DateTime(), nullable=True))
        _ensure_column(inspector, 'users', sa.Column('email_verification_token', sa.String(), nullable=True))
        _ensure_column(inspector, 'users', sa.Column('email_verified', sa.Boolean(), server_default=sa.text('true'), nullable=False))
        _ensure_column(inspector, 'users', sa.Column('oauth_id', sa.String(), nullable=True))
        _ensure_column(inspector, 'users', sa.Column('oauth_provider', sa.String(), nullable=True))

    # validation_jobs
    if 'validation_jobs' in existing_tables:
        _ensure_column(inspector, 'validation_jobs', sa.Column('export_not_in_source', sa.String(), nullable=True))
        _ensure_column(inspector, 'validation_jobs', sa.Column('export_not_in_target', sa.String(), nullable=True))
        _ensure_column(inspector, 'validation_jobs', sa.Column('export_value_mismatches', sa.String(), nullable=True))


def downgrade() -> None:
    # Intentionally non-destructive: baseline reconciliation tables may already
    # contain production data created outside earlier revisions.
    pass
