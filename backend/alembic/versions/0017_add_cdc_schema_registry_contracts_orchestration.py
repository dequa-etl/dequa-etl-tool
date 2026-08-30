"""Add CDC, Schema Registry, Data Contracts, Reverse ETL, and Orchestration tables

Revision ID: 0017_add_cdc_schema_registry_contracts_orchestration
Revises: 0016_ticket_sync_webhooks
Create Date: 2024-08-26

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = '0017_cdc_schema_contracts_orch'
down_revision = '0016_sync_assignee'
branch_labels = None
depends_on = None


def upgrade():
    # CDC Connectors
    op.create_table(
        'cdc_connectors',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('source_connection_id', sa.Integer(), nullable=False),
        sa.Column('target_connection_id', sa.Integer(), nullable=True),
        sa.Column('connector_type', sa.String(), nullable=False, server_default='debezium'),
        sa.Column('status', sa.String(), nullable=False, server_default='created'),
        sa.Column('database_host', sa.String(), nullable=True),
        sa.Column('database_port', sa.Integer(), nullable=True),
        sa.Column('database_user', sa.String(), nullable=True),
        sa.Column('database_password', sa.String(), nullable=True),
        sa.Column('database_name', sa.String(), nullable=True),
        sa.Column('database_server_name', sa.String(), nullable=True),
        sa.Column('table_include_list', sa.JSON(), nullable=True),
        sa.Column('table_exclude_list', sa.JSON(), nullable=True),
        sa.Column('column_include_list', sa.JSON(), nullable=True),
        sa.Column('column_exclude_list', sa.JSON(), nullable=True),
        sa.Column('kafka_bootstrap_servers', sa.String(), nullable=True),
        sa.Column('kafka_topic_prefix', sa.String(), nullable=True),
        sa.Column('kafka_schema_registry_url', sa.String(), nullable=True),
        sa.Column('transforms', sa.JSON(), nullable=True),
        sa.Column('snapshot_mode', sa.String(), nullable=False, server_default='initial'),
        sa.Column('last_checkpoint', sa.String(), nullable=True),
        sa.Column('last_error', sa.Text(), nullable=True),
        sa.Column('events_processed', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('started_at', sa.DateTime(), nullable=True),
        sa.Column('stopped_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['source_connection_id'], ['data_connections.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['target_connection_id'], ['data_connections.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_cdc_connectors_tenant_id', 'cdc_connectors', ['tenant_id'])
    op.create_index('ix_cdc_connectors_source_connection_id', 'cdc_connectors', ['source_connection_id'])
    op.create_index('ix_cdc_connectors_target_connection_id', 'cdc_connectors', ['target_connection_id'])

    # CDC Offsets
    op.create_table(
        'cdc_offsets',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('connector_id', sa.Integer(), nullable=False),
        sa.Column('topic', sa.String(), nullable=False),
        sa.Column('partition', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('offset', sa.String(), nullable=False),
        sa.Column('committed_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.ForeignKeyConstraint(['connector_id'], ['cdc_connectors.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_cdc_offsets_connector_id', 'cdc_offsets', ['connector_id'])
    op.create_index('ix_cdc_offsets_topic', 'cdc_offsets', ['topic'])

    # Schema Registry Entries
    op.create_table(
        'schema_registry_entries',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('subject', sa.String(), nullable=False),
        sa.Column('schema_type', sa.String(), nullable=False, server_default='avro'),
        sa.Column('schema_definition', sa.Text(), nullable=False),
        sa.Column('schema_hash', sa.String(), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('compatibility_level', sa.String(), nullable=False, server_default='BACKWARD'),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('references', sa.JSON(), nullable=True),
        sa.Column('is_deleted', sa.Boolean(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('created_by', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_schema_registry_entries_tenant_id', 'schema_registry_entries', ['tenant_id'])
    op.create_index('ix_schema_registry_entries_subject', 'schema_registry_entries', ['subject'])
    op.create_index('ix_schema_registry_entries_schema_hash', 'schema_registry_entries', ['schema_hash'])
    op.create_index('ix_schema_registry_entries_subject_version', 'schema_registry_entries', ['subject', 'version'], unique=True)

    # Data Contracts
    op.create_table(
        'data_contracts',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('dataset_name', sa.String(), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('contract_definition', sa.JSON(), nullable=False),
        sa.Column('schema_registry_entry_id', sa.Integer(), nullable=True),
        sa.Column('owner_email', sa.String(), nullable=True),
        sa.Column('owner_team', sa.String(), nullable=True),
        sa.Column('status', sa.String(), nullable=False, server_default='draft'),
        sa.Column('freshness_sla_hours', sa.Integer(), nullable=True),
        sa.Column('quality_rules', sa.JSON(), nullable=True),
        sa.Column('breaking_change_policy', sa.String(), nullable=False, server_default='BLOCK'),
        sa.Column('parent_contract_id', sa.Integer(), nullable=True),
        sa.Column('changelog', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('activated_at', sa.DateTime(), nullable=True),
        sa.Column('deprecated_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['parent_contract_id'], ['data_contracts.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['schema_registry_entry_id'], ['schema_registry_entries.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_data_contracts_tenant_id', 'data_contracts', ['tenant_id'])
    op.create_index('ix_data_contracts_dataset_name', 'data_contracts', ['dataset_name'])
    op.create_index('ix_data_contracts_parent_contract_id', 'data_contracts', ['parent_contract_id'])
    op.create_index('ix_data_contracts_schema_registry_entry_id', 'data_contracts', ['schema_registry_entry_id'])

    # Reverse ETL Syncs
    op.create_table(
        'reverse_etl_syncs',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('source_connection_id', sa.Integer(), nullable=False),
        sa.Column('source_query', sa.Text(), nullable=False),
        sa.Column('source_schedule_cron', sa.String(), nullable=True),
        sa.Column('destination_type', sa.String(), nullable=False),
        sa.Column('destination_connection_id', sa.Integer(), nullable=True),
        sa.Column('destination_config', sa.JSON(), nullable=False),
        sa.Column('sync_mode', sa.String(), nullable=False, server_default='upsert'),
        sa.Column('primary_key_columns', sa.JSON(), nullable=False, server_default='[]'),
        sa.Column('cursor_field', sa.String(), nullable=True),
        sa.Column('cursor_value', sa.String(), nullable=True),
        sa.Column('field_mapping', sa.JSON(), nullable=False, server_default='{}'),
        sa.Column('transformation_sql', sa.Text(), nullable=True),
        sa.Column('enabled', sa.Boolean(), nullable=False, server_default='1'),
        sa.Column('status', sa.String(), nullable=False, server_default='created'),
        sa.Column('last_run_at', sa.DateTime(), nullable=True),
        sa.Column('last_run_status', sa.String(), nullable=True),
        sa.Column('last_run_records', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('last_error', sa.Text(), nullable=True),
        sa.Column('next_run_at', sa.DateTime(), nullable=True),
        sa.Column('batch_size', sa.Integer(), nullable=False, server_default='1000'),
        sa.Column('rate_limit_rps', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('created_by', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['destination_connection_id'], ['data_connections.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['source_connection_id'], ['data_connections.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_reverse_etl_syncs_tenant_id', 'reverse_etl_syncs', ['tenant_id'])
    op.create_index('ix_reverse_etl_syncs_source_connection_id', 'reverse_etl_syncs', ['source_connection_id'])
    op.create_index('ix_reverse_etl_syncs_destination_connection_id', 'reverse_etl_syncs', ['destination_connection_id'])

    # Reverse ETL Sync Logs
    op.create_table(
        'reverse_etl_sync_logs',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('sync_id', sa.Integer(), nullable=False),
        sa.Column('status', sa.String(), nullable=False),
        sa.Column('records_processed', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('records_succeeded', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('records_failed', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('error_details', sa.JSON(), nullable=True),
        sa.Column('started_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('completed_at', sa.DateTime(), nullable=True),
        sa.Column('cursor_value', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['sync_id'], ['reverse_etl_syncs.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_reverse_etl_sync_logs_sync_id', 'reverse_etl_sync_logs', ['sync_id'])
    op.create_index('ix_reverse_etl_sync_logs_started_at', 'reverse_etl_sync_logs', ['started_at'])

    # Orchestration Workflows
    op.create_table(
        'orchestration_workflows',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('definition_yaml', sa.Text(), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('status', sa.String(), nullable=False, server_default='draft'),
        sa.Column('schedule_cron', sa.String(), nullable=True),
        sa.Column('is_event_driven', sa.Boolean(), nullable=False, server_default='0'),
        sa.Column('event_triggers', sa.JSON(), nullable=True),
        sa.Column('max_concurrent_runs', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('timeout_seconds', sa.Integer(), nullable=False, server_default='3600'),
        sa.Column('retry_policy', sa.JSON(), nullable=True),
        sa.Column('last_run_at', sa.DateTime(), nullable=True),
        sa.Column('last_run_status', sa.String(), nullable=True),
        sa.Column('next_run_at', sa.DateTime(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('created_by', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_orchestration_workflows_tenant_id', 'orchestration_workflows', ['tenant_id'])

    # Orchestration Runs
    op.create_table(
        'orchestration_runs',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('workflow_id', sa.Integer(), nullable=False),
        sa.Column('status', sa.String(), nullable=False, server_default='pending'),
        sa.Column('triggered_by', sa.String(), nullable=True),
        sa.Column('trigger_payload', sa.JSON(), nullable=True),
        sa.Column('dag_state', sa.JSON(), nullable=True),
        sa.Column('current_node', sa.String(), nullable=True),
        sa.Column('started_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('completed_at', sa.DateTime(), nullable=True),
        sa.Column('error_message', sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(['tenant_id'], ['tenants.id']),
        sa.ForeignKeyConstraint(['workflow_id'], ['orchestration_workflows.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_orchestration_runs_workflow_id', 'orchestration_runs', ['workflow_id'])
    op.create_index('ix_orchestration_runs_tenant_id', 'orchestration_runs', ['tenant_id'])
    op.create_index('ix_orchestration_runs_started_at', 'orchestration_runs', ['started_at'])


def downgrade():
    op.drop_table('orchestration_runs')
    op.drop_table('orchestration_workflows')
    op.drop_table('reverse_etl_sync_logs')
    op.drop_table('reverse_etl_syncs')
    op.drop_table('data_contracts')
    op.drop_table('schema_registry_entries')
    op.drop_table('cdc_offsets')
    op.drop_table('cdc_connectors')