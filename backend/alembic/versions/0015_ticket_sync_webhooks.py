"""add webhook and sync settings to ticket_integrations

Revision ID: 0015_ticket_sync
Revises: 0014_ticket_integrations
Create Date: 2026-08-21 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '0015_ticket_sync'
down_revision: Union[str, None] = '0014_ticket_integrations'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if "ticket_integrations" not in set(inspector.get_table_names()):
        return
    cols = {c["name"] for c in inspector.get_columns("ticket_integrations")}
    if "webhook_secret" not in cols:
        op.add_column("ticket_integrations", sa.Column("webhook_secret", sa.String(), nullable=True))
    if "status_mapping" not in cols:
        op.add_column("ticket_integrations", sa.Column("status_mapping", sa.JSON(), nullable=True))
    if "sync_status" not in cols:
        op.add_column("ticket_integrations", sa.Column("sync_status", sa.Boolean(), nullable=False, server_default=sa.true()))
    if "sync_comments" not in cols:
        op.add_column("ticket_integrations", sa.Column("sync_comments", sa.Boolean(), nullable=False, server_default=sa.true()))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if "ticket_integrations" not in set(inspector.get_table_names()):
        return
    cols = {c["name"] for c in inspector.get_columns("ticket_integrations")}
    if "sync_comments" in cols:
        op.drop_column("ticket_integrations", "sync_comments")
    if "sync_status" in cols:
        op.drop_column("ticket_integrations", "sync_status")
    if "status_mapping" in cols:
        op.drop_column("ticket_integrations", "status_mapping")
    if "webhook_secret" in cols:
        op.drop_column("ticket_integrations", "webhook_secret")
