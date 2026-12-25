"""add is_archived to incidents

Revision ID: 3f8c1a2e9b47
Revises: 0008
Create Date: 2026-06-18 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '3f8c1a2e9b47'
down_revision: Union[str, None] = '0008'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if 'incidents' not in existing_tables:
        op.create_table(
            'incidents',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('tenant_id', sa.Integer(), sa.ForeignKey('tenants.id'), nullable=False),
            sa.Column('pipeline_id', sa.Integer(), sa.ForeignKey('pipelines.id', ondelete='CASCADE'), nullable=False),
            sa.Column('job_id', sa.Integer(), sa.ForeignKey('validation_jobs.id', ondelete='SET NULL'), nullable=True),
            sa.Column('title', sa.String(), nullable=False),
            sa.Column('description', sa.Text(), nullable=False),
            sa.Column('status', sa.String(), nullable=False, server_default='open'),
            sa.Column('severity', sa.String(), nullable=False, server_default='critical'),
            sa.Column('assigned_to', sa.String(), nullable=True),
            sa.Column('jira_ticket_id', sa.String(), nullable=True),
            sa.Column('servicenow_ticket_id', sa.String(), nullable=True),
            sa.Column('is_archived', sa.Boolean(), nullable=False, server_default='false'),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.Column('ai_suggested_severity', sa.String(), nullable=True),
            sa.PrimaryKeyConstraint('id'),
        )
        op.create_index('ix_incidents_id', 'incidents', ['id'])
        op.create_index('ix_incidents_tenant_id', 'incidents', ['tenant_id'])
        op.create_index('ix_incidents_pipeline_id', 'incidents', ['pipeline_id'])
    else:
        cols = {c['name'] for c in inspector.get_columns('incidents')}
        if 'is_archived' not in cols:
            op.add_column('incidents', sa.Column('is_archived', sa.Boolean(), nullable=False, server_default='false'))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'incidents' in set(inspector.get_table_names()):
        cols = {c['name'] for c in inspector.get_columns('incidents')}
        if 'is_archived' in cols:
            op.drop_column('incidents', 'is_archived')
