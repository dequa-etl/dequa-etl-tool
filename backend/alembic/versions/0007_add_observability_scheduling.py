"""create observability tables and add scheduling fields

Revision ID: 0007
Revises: 0006
Create Date: 2026-06-16 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0007'
down_revision: Union[str, None] = '0006'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # ── table_observability_configs ──────────────────────────────────────────
    if 'table_observability_configs' not in existing_tables:
        # Fresh database — create the full table including scheduling columns
        op.create_table(
            'table_observability_configs',
            sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column('tenant_id', sa.Integer(), sa.ForeignKey('tenants.id'), nullable=False, index=True),
            sa.Column('connection_id', sa.Integer(), sa.ForeignKey('data_connections.id', ondelete='CASCADE'), nullable=False, index=True),
            sa.Column('table_name', sa.String(), nullable=False, index=True),
            sa.Column('enabled', sa.Boolean(), server_default='false', nullable=False),
            sa.Column('expected_trend', sa.String(), server_default='incremental', nullable=False),
            sa.Column('lookback_window', sa.String(), server_default='yesterday', nullable=False),
            sa.Column('lookback_custom_date', sa.DateTime(), nullable=True),
            sa.Column('ignore_threshold', sa.Integer(), server_default='30', nullable=False),
            sa.Column('trend_type', sa.String(), server_default='daily', nullable=False),
            sa.Column('lookback_days', sa.Integer(), server_default='7', nullable=False),
            sa.Column('max_drop_percent', sa.Float(), server_default='20.0', nullable=False),
            sa.Column('max_increase_percent', sa.Float(), nullable=True),
            sa.Column('email_recipients', sa.JSON(), nullable=True),
            sa.Column('schedule_cron', sa.String(), nullable=True),
            sa.Column('schedule_enabled', sa.Boolean(), server_default='false', nullable=False),
            sa.Column('next_run_at', sa.DateTime(), nullable=True),
            sa.Column('last_run_at', sa.DateTime(), nullable=True),
        )
    else:
        # Table already exists — add only missing scheduling columns
        existing_cols = {col['name'] for col in inspector.get_columns('table_observability_configs')}
        if 'schedule_cron' not in existing_cols:
            op.add_column('table_observability_configs',
                sa.Column('schedule_cron', sa.String(), nullable=True))
        if 'schedule_enabled' not in existing_cols:
            op.add_column('table_observability_configs',
                sa.Column('schedule_enabled', sa.Boolean(), server_default='false', nullable=False))
        if 'next_run_at' not in existing_cols:
            op.add_column('table_observability_configs',
                sa.Column('next_run_at', sa.DateTime(), nullable=True))
        if 'last_run_at' not in existing_cols:
            op.add_column('table_observability_configs',
                sa.Column('last_run_at', sa.DateTime(), nullable=True))

    # ── table_row_count_logs ─────────────────────────────────────────────────
    if 'table_row_count_logs' not in existing_tables:
        op.create_table(
            'table_row_count_logs',
            sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column('tenant_id', sa.Integer(), sa.ForeignKey('tenants.id'), nullable=False, index=True),
            sa.Column('connection_id', sa.Integer(), sa.ForeignKey('data_connections.id', ondelete='CASCADE'), nullable=False, index=True),
            sa.Column('table_name', sa.String(), nullable=False, index=True),
            sa.Column('row_count', sa.Integer(), nullable=False),
            sa.Column('measured_at', sa.DateTime(), server_default=sa.func.now(), nullable=False, index=True),
        )


def downgrade() -> None:
    op.drop_table('table_row_count_logs')
    op.drop_table('table_observability_configs')
