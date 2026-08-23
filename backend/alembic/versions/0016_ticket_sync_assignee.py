"""add sync_assignee flag to ticket_integrations

Revision ID: 0016_sync_assignee
Revises: 0015_ticket_sync
Create Date: 2026-08-21 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '0016_sync_assignee'
down_revision: Union[str, None] = '0015_ticket_sync'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if "ticket_integrations" not in set(inspector.get_table_names()):
        return
    cols = {c["name"] for c in inspector.get_columns("ticket_integrations")}
    if "sync_assignee" not in cols:
        op.add_column("ticket_integrations", sa.Column("sync_assignee", sa.Boolean(), nullable=False, server_default=sa.true()))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if "ticket_integrations" not in set(inspector.get_table_names()):
        return
    cols = {c["name"] for c in inspector.get_columns("ticket_integrations")}
    if "sync_assignee" in cols:
        op.drop_column("ticket_integrations", "sync_assignee")
