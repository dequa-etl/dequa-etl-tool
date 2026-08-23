"""add pipeline folder and job step log columns

Revision ID: 0005
Revises: a6d2fe03e895
Create Date: 2026-06-04 08:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '0005'
down_revision: Union[str, None] = 'a6d2fe03e895'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    pipeline_cols = {c['name'] for c in inspector.get_columns('pipelines')}
    if 'folder' not in pipeline_cols:
        op.add_column('pipelines', sa.Column('folder', sa.String(), nullable=True))

    job_cols = {c['name'] for c in inspector.get_columns('validation_jobs')}
    if 'step_log' not in job_cols:
        op.add_column('validation_jobs', sa.Column('step_log', sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('pipelines') as batch_op:
        batch_op.drop_column('folder')
    with op.batch_alter_table('validation_jobs') as batch_op:
        batch_op.drop_column('step_log')
