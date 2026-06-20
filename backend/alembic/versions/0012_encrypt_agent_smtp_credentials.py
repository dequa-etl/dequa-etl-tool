"""encrypt custom_agents.api_key and notification_channels.smtp_password

Revision ID: 0012_encrypt_credentials
Revises: 0011_add_llm_provider_configs
Create Date: 2026-06-20 00:00:00.000000

Note: The column types remain VARCHAR at the database level.
EncryptedString is an application-layer TypeDecorator that encrypts values
with AES-256-GCM before INSERT/UPDATE and decrypts on SELECT.
Existing plaintext rows will be returned as-is on read (decrypt_credential
is a no-op for values that don't start with 'enc::'), and will be stored
encrypted on the next write through the ORM.

"""
from typing import Sequence, Union

from alembic import op


revision: str = '0012_encrypt_credentials'
down_revision: Union[str, None] = '0011_add_llm_provider_configs'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # No DDL change needed — EncryptedString uses the same VARCHAR column type.
    # Encryption is enforced at the application layer via SQLAlchemy TypeDecorator.
    pass


def downgrade() -> None:
    pass
