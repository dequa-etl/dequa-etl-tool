"""Initial schema

Revision ID: 0001
Revises:
Create Date: 2026-05-25 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "tenants",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("name", sa.String(), unique=True, nullable=False),
        sa.Column("branding_config", sa.JSON()),
        sa.Column("subscription_tier", sa.String(), server_default="free"),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now()),
    )

    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False, index=True),
        sa.Column("email", sa.String(), unique=True, index=True, nullable=False),
        sa.Column("hashed_password", sa.String(), nullable=False),
        sa.Column("role", sa.Enum("superadmin", "tenant_admin", "data_engineer", "viewer", name="roleenum"), nullable=False, server_default="viewer"),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now()),
    )

    op.create_table(
        "data_connections",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False, index=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("db_type", sa.String(), nullable=False),
        sa.Column("connection_details", sa.JSON()),
        sa.Column("is_deleted", sa.Boolean(), server_default=sa.false()),
    )

    op.create_table(
        "pipelines",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False, index=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("description", sa.String()),
        sa.Column("source_conn_id", sa.Integer(), sa.ForeignKey("data_connections.id")),
        sa.Column("target_conn_id", sa.Integer(), sa.ForeignKey("data_connections.id")),
        sa.Column("source_table", sa.String()),
        sa.Column("target_table", sa.String()),
        sa.Column("key_columns", sa.JSON()),
        sa.Column("compare_columns", sa.JSON()),
        sa.Column("status", sa.String(), server_default="active"),
        sa.Column("is_scheduled", sa.Boolean(), server_default=sa.false()),
        sa.Column("schedule_interval", sa.String()),
        sa.Column("validation_rules", sa.JSON()),
        sa.Column("alert_threshold_percent", sa.Float(), server_default="0.0"),
        sa.Column("parent_pipeline_id", sa.Integer(), sa.ForeignKey("pipelines.id")),
        sa.Column("is_deleted", sa.Boolean(), server_default=sa.false()),
    )

    op.create_table(
        "validation_jobs",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False, index=True),
        sa.Column("pipeline_id", sa.Integer(), sa.ForeignKey("pipelines.id")),
        sa.Column("status", sa.String(), server_default="pending"),
        sa.Column("ai_root_cause_analysis", sa.String()),
        sa.Column("started_at", sa.DateTime()),
        sa.Column("completed_at", sa.DateTime()),
        sa.Column("mismatch_samples", sa.JSON()),
    )

    op.create_table(
        "validation_results",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False, index=True),
        sa.Column("job_id", sa.Integer(), sa.ForeignKey("validation_jobs.id"), nullable=False),
        sa.Column("metric_name", sa.String(), nullable=False),
        sa.Column("source_value", sa.String()),
        sa.Column("target_value", sa.String()),
        sa.Column("is_anomaly", sa.Boolean(), server_default=sa.false()),
    )

    op.create_table(
        "ai_insights",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False, index=True),
        sa.Column("job_id", sa.Integer(), sa.ForeignKey("validation_jobs.id"), nullable=False),
        sa.Column("insight_type", sa.String(), nullable=False),
        sa.Column("description", sa.String(), nullable=False),
        sa.Column("recommended_action", sa.String()),
    )

    op.create_table(
        "notification_channels",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False, index=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("channel_type", sa.String(), nullable=False),
        sa.Column("destination", sa.String(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true()),
        sa.Column("cc_addresses", sa.JSON()),
        sa.Column("bcc_addresses", sa.JSON()),
        sa.Column("smtp_host", sa.String()),
        sa.Column("smtp_port", sa.Integer()),
        sa.Column("smtp_username", sa.String()),
        sa.Column("smtp_password", sa.String()),
        sa.Column("smtp_use_tls", sa.Boolean()),
        sa.Column("notify_on_severities", sa.JSON()),
        sa.Column("pipeline_filter", sa.JSON()),
        sa.Column("last_ping_at", sa.DateTime()),
        sa.Column("last_ping_status", sa.String()),
        sa.Column("max_retries", sa.Integer(), server_default="3"),
        sa.Column("retry_delay_ms", sa.Integer(), server_default="5000"),
        sa.Column("payload_template", sa.Text()),
        sa.Column("digest_mode", sa.String(), server_default="instant"),
        sa.Column("digest_buffer", sa.JSON()),
        sa.Column("last_digest_sent_at", sa.DateTime()),
        sa.Column("rate_limit_max", sa.Integer()),
        sa.Column("rate_limit_window_hours", sa.Integer()),
        sa.Column("rate_limit_tracker", sa.JSON()),
    )

    op.create_table(
        "alert_feeds",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False, index=True),
        sa.Column("pipeline_name", sa.String()),
        sa.Column("job_id", sa.Integer()),
        sa.Column("severity", sa.String(), server_default="error"),
        sa.Column("status", sa.String(), server_default="failed"),
        sa.Column("channel_type", sa.String(), server_default="slack"),
        sa.Column("message", sa.String(), nullable=False),
        sa.Column("is_read", sa.Boolean(), server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now()),
    )

    op.create_table(
        "pipeline_audit_logs",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False, index=True),
        sa.Column("pipeline_id", sa.Integer(), sa.ForeignKey("pipelines.id", ondelete="CASCADE")),
        sa.Column("action", sa.String(), nullable=False),
        sa.Column("changed_by", sa.String(), nullable=False),
        sa.Column("changes", sa.JSON()),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("pipeline_audit_logs")
    op.drop_table("alert_feeds")
    op.drop_table("notification_channels")
    op.drop_table("ai_insights")
    op.drop_table("validation_results")
    op.drop_table("validation_jobs")
    op.drop_table("pipelines")
    op.drop_table("data_connections")
    op.drop_table("users")
    op.drop_table("tenants")
    op.execute("DROP TYPE IF EXISTS roleenum")
