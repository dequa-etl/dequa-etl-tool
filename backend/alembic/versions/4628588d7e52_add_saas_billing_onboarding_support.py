"""add_saas_billing_onboarding_support

Revision ID: 4628588d7e52
Revises: a1b2c3d4e5f6
Create Date: 2026-06-29 11:49:26.052982

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '4628588d7e52'
down_revision: Union[str, None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('tenants', sa.Column('stripe_customer_id', sa.String(), nullable=True))
    op.add_column('tenants', sa.Column('stripe_subscription_id', sa.String(), nullable=True))
    op.add_column('tenants', sa.Column('stripe_price_id', sa.String(), nullable=True))
    op.add_column('tenants', sa.Column('stripe_status', sa.String(), nullable=True))
    op.add_column('tenants', sa.Column('trial_ends_at', sa.DateTime(), nullable=True))
    bind = op.get_bind()
    if bind.dialect.name != 'sqlite':
        user_cols = {c['name'] for c in sa.inspect(bind).get_columns('users')}
        if 'email_verified' in user_cols:
            op.alter_column('users', 'email_verified',
                       existing_type=sa.BOOLEAN(),
                       nullable=False,
                       existing_server_default=sa.text('true'))


def downgrade() -> None:
    op.alter_column('users', 'email_verified',
               existing_type=sa.BOOLEAN(),
               nullable=True,
               existing_server_default=sa.text('true'))
    op.drop_column('tenants', 'trial_ends_at')
    op.drop_column('tenants', 'stripe_status')
    op.drop_column('tenants', 'stripe_price_id')
    op.drop_column('tenants', 'stripe_subscription_id')
    op.drop_column('tenants', 'stripe_customer_id')

