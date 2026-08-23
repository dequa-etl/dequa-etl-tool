"""add scheduled_reports table

Revision ID: 0003
Revises: 0002
Create Date: 2026-05-25
"""
from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'scheduled_reports' not in inspector.get_table_names():
        op.create_table(
            "scheduled_reports",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False, index=True),
            sa.Column("name", sa.String(), nullable=False),
            sa.Column("frequency", sa.String(), nullable=False, server_default="weekly"),
            sa.Column("recipients", sa.JSON(), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("include_failed_only", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("created_at", sa.DateTime(), server_default=sa.func.now()),
            sa.Column("last_sent_at", sa.DateTime(), nullable=True),
            sa.Column("next_send_at", sa.DateTime(), nullable=True),
        )


def downgrade():
    op.drop_table("scheduled_reports")
