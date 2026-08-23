"""add_channel_id_to_alert_feeds

Revision ID: b3f1a9c7d4e2
Revises: 15b7617de565
Create Date: 2026-07-15 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b3f1a9c7d4e2'
down_revision: Union[str, None] = '15b7617de565'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "alert_feeds",
        sa.Column("channel_id", sa.Integer(), sa.ForeignKey("notification_channels.id", ondelete="SET NULL"), nullable=True),
    )
    op.create_index("ix_alert_feeds_channel_id", "alert_feeds", ["channel_id"])


def downgrade() -> None:
    op.drop_index("ix_alert_feeds_channel_id", table_name="alert_feeds")
    op.drop_column("alert_feeds", "channel_id")
