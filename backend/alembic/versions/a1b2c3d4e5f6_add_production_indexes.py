"""add_production_indexes

Revision ID: a1b2c3d4e5f6
Revises: fb7668f7b3e8
Create Date: 2026-06-27 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, None] = 'fb7668f7b3e8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Index on validation_jobs.status for fast filtering by job state
    op.create_index('idx_validation_jobs_status', 'validation_jobs', ['status'], unique=False)

    # Composite index on (tenant_id, status) for tenant-scoped status queries
    op.create_index(
        'idx_validation_jobs_tenant_status',
        'validation_jobs',
        ['tenant_id', 'status'],
        unique=False,
    )

    # Index on validation_jobs.started_at for time-range queries and ordering
    op.create_index('idx_validation_jobs_started_at', 'validation_jobs', ['started_at'], unique=False)

    # Composite index on pipelines.(tenant_id, is_deleted) for soft-delete filtering
    op.create_index(
        'idx_pipelines_tenant_deleted',
        'pipelines',
        ['tenant_id', 'is_deleted'],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index('idx_pipelines_tenant_deleted', table_name='pipelines')
    op.drop_index('idx_validation_jobs_started_at', table_name='validation_jobs')
    op.drop_index('idx_validation_jobs_tenant_status', table_name='validation_jobs')
    op.drop_index('idx_validation_jobs_status', table_name='validation_jobs')
