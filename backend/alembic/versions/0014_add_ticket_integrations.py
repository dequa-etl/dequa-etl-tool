"""add ticket_integrations table and incident ticket link columns

Revision ID: 0014_ticket_integrations
Revises: b3f1a9c7d4e2
Create Date: 2026-08-21 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '0014_ticket_integrations'
down_revision: Union[str, None] = 'b3f1a9c7d4e2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "ticket_integrations" not in existing_tables:
        op.create_table(
            "ticket_integrations",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False),
            sa.Column("name", sa.String(), nullable=False),
            sa.Column("provider", sa.String(), nullable=False, server_default="jira"),
            sa.Column("base_url", sa.String(), nullable=False),
            sa.Column("project_key", sa.String(), nullable=False),
            sa.Column("email", sa.String(), nullable=True),
            sa.Column("api_token", sa.String(), nullable=True),
            sa.Column("issue_type", sa.String(), nullable=False, server_default="Bug"),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("auto_create", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_ticket_integrations_id", "ticket_integrations", ["id"])
        op.create_index("ix_ticket_integrations_tenant_id", "ticket_integrations", ["tenant_id"])

    incident_cols = {c["name"] for c in inspector.get_columns("incidents")}
    if "ticket_provider" not in incident_cols:
        op.add_column("incidents", sa.Column("ticket_provider", sa.String(), nullable=True))
    if "ticket_url" not in incident_cols:
        op.add_column("incidents", sa.Column("ticket_url", sa.String(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "incidents" in existing_tables:
        incident_cols = {c["name"] for c in inspector.get_columns("incidents")}
        if "ticket_url" in incident_cols:
            op.drop_column("incidents", "ticket_url")
        if "ticket_provider" in incident_cols:
            op.drop_column("incidents", "ticket_provider")

    if "ticket_integrations" in existing_tables:
        op.drop_index("ix_ticket_integrations_tenant_id", table_name="ticket_integrations")
        op.drop_index("ix_ticket_integrations_id", table_name="ticket_integrations")
        op.drop_table("ticket_integrations")
