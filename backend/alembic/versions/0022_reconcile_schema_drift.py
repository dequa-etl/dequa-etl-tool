"""Reconcile confirmed schema drift from 0001-0021 audit

Revision ID: 0022_reconcile_schema_drift
Revises: 0021_baseline_missing_tables
Create Date: 2026-12-25

Addresses only confirmed defects identified by the full PostgreSQL schema
parity audit while leaving historical revisions 0001-0021 untouched:
  - P0: Enforce global unique index on ticket_integrations.webhook_secret
        (inbound webhook auth token; multiple NULLs permitted in PostgreSQL).
  - P1: Align pipelines.parent_pipeline_id FK to ON DELETE SET NULL.
  - P1: Enforce NOT NULL on 11 Case-A columns where DB was looser than model
        (backfilling explicit defaults where safe; verifying zero NULLs first).
  - P2: Add 7 missing non-PK lookup indexes declared in SQLAlchemy models.

Intentionally NOT changed:
  - 21 Case-B NOT NULL columns (strictly safer; all have ORM defaults).
  - 3 CASCADE FKs on format_profiles / user_environment_permissions.
  - user_environment_permissions.role (native enum on create_all DBs, VARCHAR on migrated DBs).
  - 11 redundant ix_<table>_id indexes on already-indexed primary keys.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '0022_reconcile_schema_drift'
down_revision: Union[str, None] = '0021_baseline_missing_tables'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _ensure_index(
    inspector,
    index_name: str,
    table_name: str,
    columns: list[str],
    unique: bool = False,
) -> None:
    existing_tables = set(inspector.get_table_names())
    if table_name not in existing_tables:
        return
    for idx in inspector.get_indexes(table_name):
        if idx.get('name') == index_name:
            return
        if list(idx.get('column_names') or []) == columns and bool(idx.get('unique')) == unique:
            return
    op.create_index(index_name, table_name, columns, unique=unique)


def _set_not_null(bind, inspector, table_name: str, column_name: str, backfill_sql: Union[str, None] = None) -> None:
    existing_tables = set(inspector.get_table_names())
    if table_name not in existing_tables:
        return
    cols = {c['name']: c for c in inspector.get_columns(table_name)}
    col = cols.get(column_name)
    if col is None or not col.get('nullable', True):
        return
    if backfill_sql is not None:
        bind.execute(sa.text(f"UPDATE {table_name} SET {column_name} = {backfill_sql} WHERE {column_name} IS NULL"))
    null_count = bind.execute(sa.text(f"SELECT count(*) FROM {table_name} WHERE {column_name} IS NULL")).scalar()
    if null_count and int(null_count) > 0:
        raise RuntimeError(
            f"Cannot set {table_name}.{column_name} NOT NULL: found {null_count} existing NULL rows."
        )
    if bind.dialect.name != 'sqlite':
        op.alter_column(table_name, column_name, existing_type=col['type'], nullable=False)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # --- P0: Unique index on ticket_integrations.webhook_secret ---
    if 'ticket_integrations' in existing_tables:
        dup_count = bind.execute(
            sa.text(
                "SELECT count(*) FROM ("
                "  SELECT webhook_secret FROM ticket_integrations "
                "  WHERE webhook_secret IS NOT NULL "
                "  GROUP BY webhook_secret HAVING count(*) > 1"
                ") dups"
            )
        ).scalar()
        if dup_count and int(dup_count) > 0:
            raise RuntimeError(
                f"Cannot create unique index on ticket_integrations.webhook_secret: "
                f"found {dup_count} duplicate non-NULL secrets."
            )
        # Replace non-unique index on webhook_secret if present
        for idx in inspector.get_indexes('ticket_integrations'):
            if list(idx.get('column_names') or []) == ['webhook_secret'] and not idx.get('unique'):
                op.drop_index(idx['name'], table_name='ticket_integrations')
        _ensure_index(
            inspector,
            'ix_ticket_integrations_webhook_secret',
            'ticket_integrations',
            ['webhook_secret'],
            unique=True,
        )

    # --- P1: Align pipelines.parent_pipeline_id FK to ON DELETE SET NULL ---
    if bind.dialect.name != 'sqlite' and 'pipelines' in existing_tables:
        for fk in inspector.get_foreign_keys('pipelines'):
            if (
                fk.get('constrained_columns') == ['parent_pipeline_id']
                and fk.get('referred_table') == 'pipelines'
                and (fk.get('options') or {}).get('ondelete') != 'SET NULL'
            ):
                if fk.get('name'):
                    op.drop_constraint(fk['name'], 'pipelines', type_='foreignkey')
                op.create_foreign_key(
                    'fk_pipelines_parent_pipeline_id_pipelines',
                    'pipelines',
                    'pipelines',
                    ['parent_pipeline_id'],
                    ['id'],
                    ondelete='SET NULL',
                )
                break

    # --- P1: Enforce NOT NULL on 11 Case-A columns ---
    _set_not_null(bind, inspector, 'alert_feeds', 'is_read', backfill_sql='false')
    _set_not_null(bind, inspector, 'data_connections', 'connection_details')
    _set_not_null(bind, inspector, 'data_connections', 'is_deleted', backfill_sql='false')
    _set_not_null(bind, inspector, 'notification_channels', 'is_active', backfill_sql='true')
    _set_not_null(bind, inspector, 'notification_channels', 'max_retries', backfill_sql='3')
    _set_not_null(bind, inspector, 'notification_channels', 'retry_delay_ms', backfill_sql='5000')
    _set_not_null(bind, inspector, 'notification_channels', 'digest_mode', backfill_sql="'instant'")
    _set_not_null(bind, inspector, 'pipeline_audit_logs', 'pipeline_id')
    _set_not_null(bind, inspector, 'pipelines', 'is_scheduled', backfill_sql='false')
    _set_not_null(bind, inspector, 'pipelines', 'alert_threshold_percent', backfill_sql='0.0')
    _set_not_null(bind, inspector, 'pipelines', 'is_deleted', backfill_sql='false')

    # --- P2: Add 7 missing non-PK lookup indexes ---
    _ensure_index(inspector, 'ix_cdc_offsets_tenant_id', 'cdc_offsets', ['tenant_id'])
    _ensure_index(inspector, 'ix_reconciliation_strategies_source_conn_id', 'reconciliation_strategies', ['source_conn_id'])
    _ensure_index(inspector, 'ix_reconciliation_strategies_source_table', 'reconciliation_strategies', ['source_table'])
    _ensure_index(inspector, 'ix_reconciliation_strategies_target_conn_id', 'reconciliation_strategies', ['target_conn_id'])
    _ensure_index(inspector, 'ix_reconciliation_strategies_target_table', 'reconciliation_strategies', ['target_table'])
    _ensure_index(inspector, 'ix_reverse_etl_sync_logs_tenant_id', 'reverse_etl_sync_logs', ['tenant_id'])
    _ensure_index(inspector, 'ix_strategy_events_user_id', 'strategy_events', ['user_id'])


def downgrade() -> None:
    # Intentionally non-destructive for data-integrity constraints; only drop
    # added non-unique lookup indexes on rollback.
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())
    for idx_name, table_name in (
        ('ix_strategy_events_user_id', 'strategy_events'),
        ('ix_reverse_etl_sync_logs_tenant_id', 'reverse_etl_sync_logs'),
        ('ix_reconciliation_strategies_target_table', 'reconciliation_strategies'),
        ('ix_reconciliation_strategies_target_conn_id', 'reconciliation_strategies'),
        ('ix_reconciliation_strategies_source_table', 'reconciliation_strategies'),
        ('ix_reconciliation_strategies_source_conn_id', 'reconciliation_strategies'),
        ('ix_cdc_offsets_tenant_id', 'cdc_offsets'),
    ):
        if table_name in existing_tables:
            existing_ix = {ix['name'] for ix in inspector.get_indexes(table_name)}
            if idx_name in existing_ix:
                op.drop_index(idx_name, table_name=table_name)
