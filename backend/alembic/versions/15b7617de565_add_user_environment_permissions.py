"""add_user_environment_permissions

Revision ID: 15b7617de565
Revises: 0013
Create Date: 2026-07-07 08:43:45.156334

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '15b7617de565'
down_revision: Union[str, None] = '0013'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "user_environment_permissions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("environment_id", sa.Integer(), sa.ForeignKey("environments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", sa.String(), nullable=False, server_default="viewer"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_user_environment_permissions_id", "user_environment_permissions", ["id"])
    op.create_index("ix_user_environment_permissions_user_id", "user_environment_permissions", ["user_id"])
    op.create_index("ix_user_environment_permissions_environment_id", "user_environment_permissions", ["environment_id"])
    op.create_index("ix_user_environment_permissions_tenant_id", "user_environment_permissions", ["tenant_id"])


def downgrade() -> None:
    op.drop_index("ix_user_environment_permissions_tenant_id", table_name="user_environment_permissions")
    op.drop_index("ix_user_environment_permissions_environment_id", table_name="user_environment_permissions")
    op.drop_index("ix_user_environment_permissions_user_id", table_name="user_environment_permissions")
    op.drop_index("ix_user_environment_permissions_id", table_name="user_environment_permissions")
    op.drop_table("user_environment_permissions")
