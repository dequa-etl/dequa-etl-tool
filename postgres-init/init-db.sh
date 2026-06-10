#!/bin/bash
set -e

# Create databases only if they don't already exist (idempotent)
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    SELECT 'CREATE DATABASE etl_saas_db'
    WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'etl_saas_db')\gexec

    SELECT 'CREATE DATABASE airflow_db'
    WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'airflow_db')\gexec
EOSQL
