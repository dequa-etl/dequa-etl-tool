"""add missing trend columns to table_observability_configs

Revision ID: 0008
Revises: 0007
Create Date: 2026-06-16 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0008'
down_revision: Union[str, None] = '0007'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if 'table_observability_configs' not in existing_tables:
        return  # 0007 will create it with all columns

    existing_cols = {col['name'] for col in inspector.get_columns('table_observability_configs')}

    if 'trend_type' not in existing_cols:
        op.add_column('table_observability_configs',
            sa.Column('trend_type', sa.String(), server_default='daily', nullable=False))
    if 'lookback_days' not in existing_cols:
        op.add_column('table_observability_configs',
            sa.Column('lookback_days', sa.Integer(), server_default='7', nullable=False))
    if 'max_drop_percent' not in existing_cols:
        op.add_column('table_observability_configs',
            sa.Column('max_drop_percent', sa.Float(), server_default='20.0', nullable=False))
    if 'max_increase_percent' not in existing_cols:
        op.add_column('table_observability_configs',
            sa.Column('max_increase_percent', sa.Float(), nullable=True))
    if 'email_recipients' not in existing_cols:
        op.add_column('table_observability_configs',
            sa.Column('email_recipients', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('table_observability_configs', 'email_recipients')
    op.drop_column('table_observability_configs', 'max_increase_percent')
    op.drop_column('table_observability_configs', 'max_drop_percent')
    op.drop_column('table_observability_configs', 'lookback_days')
    op.drop_column('table_observability_configs', 'trend_type')
