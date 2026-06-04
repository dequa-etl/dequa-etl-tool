"""add job progress and estimation columns

Revision ID: 0004
Revises: 0003
Create Date: 2026-06-04
"""
from alembic import op
import sqlalchemy as sa

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade():
    # SQLite requires server_default for non-nullable columns added in migrations
    op.add_column("validation_jobs", sa.Column("progress_percent", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("validation_jobs", sa.Column("current_step", sa.String(), nullable=True))
    op.add_column("validation_jobs", sa.Column("estimated_duration_seconds", sa.Integer(), nullable=True))


def downgrade():
    with op.batch_alter_table("validation_jobs") as batch_op:
        batch_op.drop_column("progress_percent")
        batch_op.drop_column("current_step")
        batch_op.drop_column("estimated_duration_seconds")
