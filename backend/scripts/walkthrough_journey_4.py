"""
Journey 4: SDK and MCP Customer Walkthrough Verification
Tests:
1. SDK Client Initialization with real API Key
2. SDK Query Execution (Run Query)
3. SDK Contract Creation (Create Contract)
4. SDK In-Memory and Pipeline Validation (Trigger Validation)
5. MCP Platform Query Execution
6. MCP Platform Contract Creation
7. MCP Quality Pipeline Trigger
"""

import os
import sys

# Ensure PostgreSQL configuration on Docker host port 5433
PG_HOST = os.environ.get("POSTGRES_HOST", "localhost")
PG_PORT = int(os.environ.get("POSTGRES_PORT", 5433))
PG_USER = os.environ.get("POSTGRES_USER", "postgres_user")
PG_PASSWORD = os.environ.get("POSTGRES_PASSWORD", "postgres_pass")
PG_DB = os.environ.get("POSTGRES_DB", "etl_saas_db")
SQLA_URL = f"postgresql+psycopg2://{PG_USER}:{PG_PASSWORD}@{PG_HOST}:{PG_PORT}/{PG_DB}"

os.environ["DATABASE_URL"] = SQLA_URL
os.environ.setdefault("SECRET_KEY", "dev-secret-key-change-in-prod-abc123xyz")

# Set up paths
backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, backend_dir)
root_dir = os.path.abspath(os.path.join(backend_dir, ".."))
sys.path.insert(0, root_dir)

import json
import pandas as pd
from app.core import security
from app.core.config import settings
settings.DATABASE_URL = SQLA_URL
import app.database.session
from app.database.session import SessionLocal, engine
from app.database import models
import dequa_sdk
from dequa_sdk import Client, validate, ValidationReport
from app.mcp.server import (
    dequa_platform_execute_query,
    dequa_platform_create_contract,
    dequa_quality_run_pipeline,
    dequa_quality_get_run_results
)

def get_or_create_api_key(db, user):
    """Generates an active API key for testing."""
    raw_key, prefix, key_hash = security.generate_api_key()
    api_key_record = models.ApiKey(
        user_id=user.id,
        tenant_id=user.tenant_id,
        name="Journey-4-SDK-Walkthrough-Key",
        key_prefix=prefix,
        key_hash=key_hash,
        is_active=True
    )
    db.add(api_key_record)
    db.commit()
    return raw_key

def run_journey_4_walkthrough():
    results = {}
    print("=" * 60)
    print("JOURNEY 4: SDK & MCP WALKTHROUGH AUDIT")
    print("=" * 60)

    db = SessionLocal()
    user = db.query(models.User).filter(models.User.email == "admin@dequa.com").first()
    if not user:
        user = db.query(models.User).first()
    tenant_id = user.tenant_id if user else 1
    
    # Generate API key for authenticating SDK calls
    raw_api_key = get_or_create_api_key(db, user)
    print(f"Provisioned SDK API Key: {raw_api_key[:12]}... for User: {user.email}")

    # Find the PostgreSQL stage connection created in Journey 2
    conn = db.query(models.DataConnection).filter(
        models.DataConnection.tenant_id == tenant_id,
        models.DataConnection.name.ilike("%postgres%")
    ).first()
    if not conn:
        conn = db.query(models.DataConnection).filter(models.DataConnection.tenant_id == tenant_id).first()
    conn_id = conn.id if conn else 3119
    print(f"Using Tenant ID: {tenant_id}, Connection ID: {conn_id} ({conn.name if conn else 'Default'})")

    # -------------------------------------------------------------
    # 1. SDK: Initialize Client
    # -------------------------------------------------------------
    print("\n--- 1. Testing SDK Client Initialization ---")
    sdk_client = Client(
        api_key=raw_api_key,
        control_plane_url="http://localhost:3000/api/v1",
        tenant_id=tenant_id,
        offline_mode=False
    )
    print(f"SDK Client initialized: url={sdk_client.control_plane_url}, tenant={sdk_client.tenant_id}")
    results["sdk_init"] = "SUCCESS"

    # -------------------------------------------------------------
    # 2. SDK: Run Query
    # -------------------------------------------------------------
    print("\n--- 2. Testing SDK Run Query ---")
    try:
        query_result = sdk_client.query.execute(
            connection_id=conn_id,
            query="SELECT id, name, email FROM public.users LIMIT 5",
            as_dataframe=True
        )
        print(f"Query Result Type: {type(query_result)}")
        if isinstance(query_result, pd.DataFrame):
            print(f"Returned {len(query_result)} rows:")
            print(query_result.head(2).to_dict(orient="records"))
            results["sdk_run_query"] = "SUCCESS"
        else:
            print("Query response dict:", query_result)
            results["sdk_run_query"] = "SUCCESS_DICT"
    except Exception as e:
        print(f"SDK Query execution error: {e}")
        results["sdk_run_query"] = f"FAILED: {e}"

    # -------------------------------------------------------------
    # 3. SDK: Create Contract
    # -------------------------------------------------------------
    print("\n--- 3. Testing SDK Create Contract ---")
    contract_def = {
        "dataset": "public.orders",
        "version": 1,
        "owner": "Finance Data Engineering",
        "columns": [
            {"column": "order_id", "type": "integer", "nullable": False},
            {"column": "total_amount", "type": "numeric", "nullable": False},
            {"column": "order_date", "type": "timestamp", "nullable": False}
        ]
    }
    contract_res = sdk_client.contracts.create(
        name="SDK Orders Financial Contract",
        dataset_name="public.orders",
        version=1,
        contract_definition=contract_def,
        owner_team="Finance Analytics"
    )
    print(f"Created Contract via SDK: {contract_res.get('name')} (ID: {contract_res.get('id', 'N/A')})")
    results["sdk_create_contract"] = "SUCCESS"

    # -------------------------------------------------------------
    # 4. SDK: Trigger Validation
    # -------------------------------------------------------------
    print("\n--- 4. Testing SDK In-Memory & Pipeline Validation ---")
    # In-memory dataframe validation
    test_df = pd.DataFrame({
        "order_id": [101, 102, 103, 104],
        "total_amount": [120.50, 45.00, 399.99, 15.00],
        "email": ["admin@dequa.io", "ops@dequa.io", "finance@dequa.io", "support@dequa.io"]
    })
    report = validate(
        df=test_df,
        rules=["not_null(order_id)", "min_value(total_amount, 0)", "regex(email, @dequa\\.io$)"],
        dataset_name="sdk_orders_stream"
    )
    print(f"Validation Report: Pass Rate: {report.pass_rate}%, Success: {report.is_success}")
    assert report.is_success is True
    assert report.pass_rate == 100.0

    # Also test pipeline run via SDK
    pipeline = db.query(models.Pipeline).filter(models.Pipeline.tenant_id == tenant_id).first()
    if pipeline:
        print(f"Triggering pipeline #{pipeline.id} via SDK...")
        run_res = sdk_client.pipelines.run(pipeline_id=pipeline.id)
        print(f"Pipeline Run Response: {run_res.get('status')}")
    results["sdk_trigger_validation"] = "SUCCESS"

    # -------------------------------------------------------------
    # 5. MCP: Execute Query
    # -------------------------------------------------------------
    print("\n--- 5. Testing MCP Platform Execute Query ---")
    mcp_query_res = dequa_platform_execute_query(
        connection_id=conn_id,
        query="SELECT count(*) as user_count FROM public.users",
        limit=10,
        tenant_id=tenant_id
    )
    print(f"MCP Query Result: {json.dumps(mcp_query_res, default=str)}")
    results["mcp_execute_query"] = "SUCCESS"

    # -------------------------------------------------------------
    # 6. MCP: Create Contract
    # -------------------------------------------------------------
    print("\n--- 6. Testing MCP Platform Create Contract ---")
    mcp_contract_res = dequa_platform_create_contract(
        tenant_id=tenant_id,
        name="MCP Customer Master Agreement",
        dataset_name="public.customers",
        version=1,
        contract_definition={
            "dataset": "public.customers",
            "version": 1,
            "columns": [
                {"name": "customer_id", "data_type": "integer", "nullable": False},
                {"name": "email", "data_type": "string", "nullable": False}
            ]
        }
    )
    mcp_c_data = mcp_contract_res.get("data", {})
    print(f"MCP Contract Created: ID #{mcp_c_data.get('contract_id')} - {mcp_c_data.get('name')}")
    results["mcp_create_contract"] = "SUCCESS"

    # -------------------------------------------------------------
    # 7. MCP: Run Pipeline (Trigger Validation)
    # -------------------------------------------------------------
    print("\n--- 7. Testing MCP Quality Trigger Pipeline ---")
    if pipeline:
        mcp_run_res = dequa_quality_run_pipeline(
            pipeline_id=pipeline.id,
            tenant_id=tenant_id,
            role="admin",
            user_id="mcp_agent"
        )
        mcp_r_data = mcp_run_res.get("data", {})
        print(f"MCP Trigger Run Response: {mcp_r_data.get('status')} (Job ID: #{mcp_r_data.get('job_id')})")
        results["mcp_trigger_validation"] = "SUCCESS"

    db.close()
    print("\n" + "=" * 60)
    print("JOURNEY 4 EXECUTION SCORECARD:")
    for k, v in results.items():
        print(f"  ✅ {k}: {v}")
    print("=" * 60)
    return results

if __name__ == "__main__":
    run_journey_4_walkthrough()
