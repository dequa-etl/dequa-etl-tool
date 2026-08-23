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
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    job_cols = {c['name'] for c in inspector.get_columns('validation_jobs')}

    if 'progress_percent' not in job_cols:
        op.add_column("validation_jobs", sa.Column("progress_percent", sa.Integer(), nullable=False, server_default="0"))
    if 'current_step' not in job_cols:
        op.add_column("validation_jobs", sa.Column("current_step", sa.String(), nullable=True))
    if 'estimated_duration_seconds' not in job_cols:
        op.add_column("validation_jobs", sa.Column("estimated_duration_seconds", sa.Integer(), nullable=True))


def downgrade():
    with op.batch_alter_table("validation_jobs") as batch_op:
        batch_op.drop_column("progress_percent")
        batch_op.drop_column("current_step")
        batch_op.drop_column("estimated_duration_seconds")
