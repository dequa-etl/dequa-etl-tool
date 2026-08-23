"""add acknowledged anomalies table

Revision ID: a6d2fe03e895
Revises: 0004
Create Date: 2026-06-04 07:51:09.116895

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'a6d2fe03e895'
down_revision: Union[str, None] = '0004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if 'acknowledged_anomalies' not in existing_tables:
        op.create_table(
            'acknowledged_anomalies',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('pipeline_id', sa.Integer(), nullable=False),
            sa.Column('key_value', sa.String(), nullable=False),
            sa.Column('column_name', sa.String(), nullable=True),
            sa.Column('reason', sa.String(), nullable=True),
            sa.Column('acknowledged_by', sa.String(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('tenant_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['pipeline_id'], ['pipelines.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        op.create_index(op.f('ix_acknowledged_anomalies_id'), 'acknowledged_anomalies', ['id'], unique=False)
        op.create_index(op.f('ix_acknowledged_anomalies_key_value'), 'acknowledged_anomalies', ['key_value'], unique=False)
        op.create_index(op.f('ix_acknowledged_anomalies_pipeline_id'), 'acknowledged_anomalies', ['pipeline_id'], unique=False)
        op.create_index(op.f('ix_acknowledged_anomalies_tenant_id'), 'acknowledged_anomalies', ['tenant_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_acknowledged_anomalies_tenant_id'), table_name='acknowledged_anomalies')
    op.drop_index(op.f('ix_acknowledged_anomalies_pipeline_id'), table_name='acknowledged_anomalies')
    op.drop_index(op.f('ix_acknowledged_anomalies_key_value'), table_name='acknowledged_anomalies')
    op.drop_index(op.f('ix_acknowledged_anomalies_id'), table_name='acknowledged_anomalies')
    op.drop_table('acknowledged_anomalies')
