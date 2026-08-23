"""add environments table and environment_id FKs

Revision ID: 0013
Revises: 4628588d7e52
Create Date: 2026-07-06 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import text

revision: str = '0013'
down_revision: Union[str, None] = '4628588d7e52'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

ENV_SCOPED_TABLES = [
    "data_connections",
    "pipelines",
    "validation_jobs",
    "incidents",
    "alert_feeds",
    "scheduled_reports",
]


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "environments" not in existing_tables:
        op.create_table(
            "environments",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=False),
            sa.Column("name", sa.String(), nullable=False),
            sa.Column("label", sa.String(), nullable=False),
            sa.Column("color", sa.String(), nullable=False, server_default="blue"),
            sa.Column("description", sa.String(), nullable=True),
            sa.Column("is_prod", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_environments_id", "environments", ["id"])
        op.create_index("ix_environments_tenant_id", "environments", ["tenant_id"])

    for table in ENV_SCOPED_TABLES:
        cols = {c["name"] for c in inspector.get_columns(table)}
        if "environment_id" not in cols:
            op.add_column(
                table,
                sa.Column("environment_id", sa.Integer(), sa.ForeignKey("environments.id", ondelete="SET NULL"), nullable=True),
            )
            op.create_index(f"ix_{table}_environment_id", table, ["environment_id"])

    # Backfill: give every existing tenant a default "Production" environment
    # and assign all of its existing rows to it.
    tenant_ids = [row[0] for row in bind.execute(text("SELECT id FROM tenants")).fetchall()]
    for tenant_id in tenant_ids:
        existing_default = bind.execute(
            text("SELECT id FROM environments WHERE tenant_id = :tid AND is_default = true"),
            {"tid": tenant_id},
        ).fetchone()
        if existing_default:
            env_id = existing_default[0]
        else:
            bind.execute(
                text(
                    "INSERT INTO environments (tenant_id, name, label, color, is_prod, is_default) "
                    "VALUES (:tid, 'production', 'Production', 'blue', true, true)"
                ),
                {"tid": tenant_id},
            )
            env_id = bind.execute(
                text("SELECT id FROM environments WHERE tenant_id = :tid AND is_default = true"),
                {"tid": tenant_id},
            ).fetchone()[0]

        for table in ENV_SCOPED_TABLES:
            bind.execute(
                text(f"UPDATE {table} SET environment_id = :eid WHERE tenant_id = :tid AND environment_id IS NULL"),
                {"eid": env_id, "tid": tenant_id},
            )


def downgrade() -> None:
    for table in ENV_SCOPED_TABLES:
        with op.batch_alter_table(table) as batch_op:
            batch_op.drop_index(f"ix_{table}_environment_id")
            batch_op.drop_column("environment_id")
    op.drop_index("ix_environments_tenant_id", table_name="environments")
    op.drop_index("ix_environments_id", table_name="environments")
    op.drop_table("environments")
