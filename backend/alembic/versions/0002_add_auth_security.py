"""Add auth security columns and api_keys table

Revision ID: 0002
Revises: 0001
Create Date: 2026-05-25 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())
    user_cols = {c['name'] for c in inspector.get_columns('users')}

    security_cols = [
        ("last_login_at",                  sa.Column("last_login_at",                  sa.DateTime(),  nullable=True)),
        ("failed_login_attempts",          sa.Column("failed_login_attempts",          sa.Integer(),   server_default="0", nullable=False)),
        ("locked_until",                   sa.Column("locked_until",                   sa.DateTime(),  nullable=True)),
        ("password_reset_token_hash",      sa.Column("password_reset_token_hash",      sa.String(),    nullable=True)),
        ("password_reset_expires_at",      sa.Column("password_reset_expires_at",      sa.DateTime(),  nullable=True)),
        ("totp_secret",                    sa.Column("totp_secret",                    sa.String(),    nullable=True)),
        ("totp_enabled",                   sa.Column("totp_enabled",                   sa.Boolean(),   server_default=sa.false(), nullable=False)),
        ("last_action",                    sa.Column("last_action",                    sa.String(),    nullable=True)),
        ("two_fa_pending_token",           sa.Column("two_fa_pending_token",           sa.String(),    nullable=True)),
        ("two_fa_pending_expires_at",      sa.Column("two_fa_pending_expires_at",      sa.DateTime(),  nullable=True)),
        ("refresh_token_hash",             sa.Column("refresh_token_hash",             sa.String(),    nullable=True)),
        ("refresh_token_expires_at",       sa.Column("refresh_token_expires_at",       sa.DateTime(),  nullable=True)),
    ]
    for col_name, col_def in security_cols:
        if col_name not in user_cols:
            op.add_column("users", col_def)

    if 'api_keys' not in existing_tables:
        op.create_table(
            "api_keys",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False, index=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False, index=True),
            sa.Column("name", sa.String(), nullable=False),
            sa.Column("key_prefix", sa.String(), nullable=False),
            sa.Column("key_hash", sa.String(), nullable=False, unique=True),
            sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
            sa.Column("created_at", sa.DateTime(), server_default=sa.func.now()),
            sa.Column("last_used_at", sa.DateTime(), nullable=True),
            sa.Column("expires_at", sa.DateTime(), nullable=True),
        )


def downgrade() -> None:
    op.drop_table("api_keys")
    for col in [
        "totp_enabled", "totp_secret",
        "password_reset_expires_at", "password_reset_token_hash",
        "locked_until", "failed_login_attempts", "last_login_at",
    ]:
        op.drop_column("users", col)
