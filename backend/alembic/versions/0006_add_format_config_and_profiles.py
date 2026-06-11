"""add format_config to pipelines and format_profiles table

Revision ID: 0006
Revises: 0005
Create Date: 2026-06-11 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0006'
down_revision: Union[str, None] = '0005'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Phase 8: per-column format normalization config on each pipeline
    op.add_column('pipelines', sa.Column('format_config', sa.JSON(), nullable=True))

    # Phase 8 F14: reusable named format profiles per tenant
    op.create_table(
        'format_profiles',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('tenant_id', sa.Integer(), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('description', sa.String(), nullable=True),
        sa.Column('config', sa.JSON(), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_format_profiles_id', 'format_profiles', ['id'])
    op.create_index('ix_format_profiles_tenant_id', 'format_profiles', ['tenant_id'])


def downgrade() -> None:
    op.drop_index('ix_format_profiles_tenant_id', table_name='format_profiles')
    op.drop_index('ix_format_profiles_id', table_name='format_profiles')
    op.drop_table('format_profiles')
    with op.batch_alter_table('pipelines') as batch_op:
        batch_op.drop_column('format_config')
