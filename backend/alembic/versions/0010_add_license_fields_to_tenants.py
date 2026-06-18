"""add license fields to tenants

Revision ID: 0010_add_license
Revises: 3f8c1a2e9b47
Create Date: 2026-06-18 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0010_add_license'
down_revision: Union[str, None] = '3f8c1a2e9b47'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('tenants', sa.Column('license_key', sa.String(), nullable=True))
    op.add_column('tenants', sa.Column('license_tier', sa.String(), nullable=True, server_default='trial'))
    op.add_column('tenants', sa.Column('license_expires_at', sa.DateTime(), nullable=True))
    op.add_column('tenants', sa.Column('license_max_users', sa.Integer(), nullable=True, server_default='3'))
    op.add_column('tenants', sa.Column('license_customer_name', sa.String(), nullable=True))


def downgrade() -> None:
    for col in ['license_customer_name', 'license_max_users', 'license_expires_at', 'license_tier', 'license_key']:
        op.drop_column('tenants', col)
