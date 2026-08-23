"""add llm_provider_configs table

Revision ID: 0011_add_llm_provider_configs
Revises: 0010_add_license
Create Date: 2026-06-20 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0011_add_llm_provider_configs'
down_revision: Union[str, None] = '0010_add_license'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'llm_provider_configs',
        sa.Column('id', sa.Integer(), primary_key=True, index=True),
        sa.Column('tenant_id', sa.Integer(), sa.ForeignKey('tenants.id'), nullable=False, index=True),
        sa.Column('provider_key', sa.String(), nullable=False, index=True),
        sa.Column('enabled', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('api_key', sa.String(), nullable=True),
        sa.Column('model', sa.String(), nullable=True),
        sa.Column('custom_url', sa.String(), nullable=True),
        sa.Column('is_default', sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_table('llm_provider_configs')
