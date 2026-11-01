"""Add reconciliation_strategies table for MCP v2 persistence

Revision ID: 0019_add_reconciliation_strategies
Revises: 0018_add_user_sessions
Create Date: 2026-10-31

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '0019_add_reconciliation_strategies'
down_revision = '0018_add_user_sessions'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'reconciliation_strategies',
        sa.Column('id', sa.String(length=64), nullable=False),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('source_conn_id', sa.Integer(), nullable=False),
        sa.Column('target_conn_id', sa.Integer(), nullable=False),
        sa.Column('source_table', sa.String(), nullable=False),
        sa.Column('target_table', sa.String(), nullable=False),
        sa.Column('created_by', sa.String(), nullable=True),
        sa.Column('approved_by', sa.String(), nullable=True),
        sa.Column('status', sa.String(length=32), nullable=False, server_default='PENDING_APPROVAL'),
        sa.Column('strategy_json', sa.JSON(), nullable=False),
        sa.Column('confidence_report', sa.JSON(), nullable=True),
        sa.Column('schema_hash', sa.String(length=64), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('expires_at', sa.DateTime(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.text('CURRENT_TIMESTAMP')),
        sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.text('CURRENT_TIMESTAMP')),
        sa.ForeignKeyConstraint(['source_conn_id'], ['data_connections.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['target_conn_id'], ['data_connections.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_reconciliation_strategies_id', 'reconciliation_strategies', ['id'])
    op.create_index('ix_reconciliation_strategies_tenant_id', 'reconciliation_strategies', ['tenant_id'])
    op.create_index('ix_reconciliation_strategies_schema_hash', 'reconciliation_strategies', ['schema_hash'])
    op.create_index('ix_reconciliation_strategies_status', 'reconciliation_strategies', ['status'])
    op.create_index('ix_reconciliation_strategies_tenant_status', 'reconciliation_strategies', ['tenant_id', 'status'])
    op.create_index('ix_reconciliation_strategies_tenant_hash', 'reconciliation_strategies', ['tenant_id', 'schema_hash'])


def downgrade():
    op.drop_table('reconciliation_strategies')

