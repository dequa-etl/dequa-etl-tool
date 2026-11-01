"""Add strategy_events table for MCP v2 audit trail

Revision ID: 0020_add_strategy_events
Revises: 0019_add_reconciliation_strategies
Create Date: 2026-10-31

"""
from alembic import op
import sqlalchemy as sa

revision = '0020_add_strategy_events'
down_revision = '0019_add_reconciliation_strategies'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'strategy_events',
        sa.Column('id', sa.String(length=64), nullable=False),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('strategy_id', sa.String(length=64), nullable=False),
        sa.Column('user_id', sa.String(length=64), nullable=True),
        sa.Column('event_type', sa.String(length=32), nullable=False),
        sa.Column('event_timestamp', sa.DateTime(), nullable=False, server_default=sa.text('CURRENT_TIMESTAMP')),
        sa.Column('details_json', sa.JSON(), nullable=True),
        sa.ForeignKeyConstraint(['strategy_id'], ['reconciliation_strategies.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_strategy_events_id', 'strategy_events', ['id'])
    op.create_index('ix_strategy_events_tenant_id', 'strategy_events', ['tenant_id'])
    op.create_index('ix_strategy_events_strategy_id', 'strategy_events', ['strategy_id'])
    op.create_index('ix_strategy_events_event_type', 'strategy_events', ['event_type'])
    op.create_index('ix_strategy_events_event_timestamp', 'strategy_events', ['event_timestamp'])
    op.create_index('ix_strategy_events_strategy_time', 'strategy_events', ['strategy_id', 'event_timestamp'])


def downgrade():
    op.drop_index('ix_strategy_events_strategy_time', table_name='strategy_events')
    op.drop_index('ix_strategy_events_event_timestamp', table_name='strategy_events')
    op.drop_index('ix_strategy_events_event_type', table_name='strategy_events')
    op.drop_index('ix_strategy_events_strategy_id', table_name='strategy_events')
    op.drop_index('ix_strategy_events_tenant_id', table_name='strategy_events')
    op.drop_index('ix_strategy_events_id', table_name='strategy_events')
    op.drop_table('strategy_events')

