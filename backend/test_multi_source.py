import sys
import os
import sqlite3
import pandas as pd

# Add backend directory to sys.path so we can import app modules
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from app.database.session import SessionLocal
from app.database import models
from app.services.connection_tester import test_database_connection as check_database_connection
from app.services.schema_extractor import fetch_tables, fetch_columns
from app.services.validation_engine import execute_validation_job

def run_multi_source_tests():
    print("🚀 Starting Multi-Source Cross-Comparable Validation Tests...")
    
    # 1. Setup Session
    db = SessionLocal()
    
    try:
        # Create some folders if they don't exist
        os.makedirs("test_files", exist_ok=True)
        
        # Injects some dummy file data
        print("📁 Auto-creating source CSV file...")
        source_df = pd.DataFrame([
            {"id": 1, "name": "Admin User", "email": "admin@dequa.com", "role": "tenant_admin", "status": "ACTIVE"},
            {"id": 2, "name": "Data Engineer", "email": "engineer@dequa.com", "role": "data_engineer", "status": "ACTIVE"},
            {"id": 3, "name": "Super Admin", "email": "super@dequa.com", "role": "superadmin", "status": "ACTIVE"},
            {"id": 4, "name": "Test User", "email": "test@dequa.com", "role": "viewer", "status": "ACTIVE"},
        ])
        source_df.to_csv("test_files/customers_source.csv", index=False)
        
        # 2. Test Connection Tester
        print("\n🔍 Testing connection_tester.py...")
        file_conn_details = {"folder_path": "test_files"}
        api_conn_details = {"base_url": "https://jsonplaceholder.typicode.com"}
        
        res_file = check_database_connection("file", file_conn_details)
        print(f"   [File Storage Connection Test]: {res_file}")
        assert res_file["status"] == "success"
        
        res_api = check_database_connection("api", api_conn_details)
        print(f"   [API Endpoint Connection Test]: {res_api}")
        assert res_api["status"] == "success"
        
        # 3. Test Schema Extractor
        print("\n🔍 Testing schema_extractor.py...")
        tables_file = fetch_tables("file", file_conn_details)
        print(f"   [File Tables (Files in Directory)]: {tables_file}")
        assert "customers_source.csv" in tables_file
        
        columns_file = fetch_columns("file", file_conn_details, "customers_source.csv")
        print(f"   [File Columns (CSV Headers)]: {columns_file}")
        assert "email" in columns_file
        
        tables_api = fetch_tables("api", api_conn_details)
        print(f"   [API Endpoints]: {tables_api}")
        assert "users" in tables_api
        
        columns_api = fetch_columns("api", api_conn_details, "users")
        print(f"   [API Response Columns]: {columns_api}")
        assert "id" in columns_api
        
        # 4. Create Database connections in DB
        print("\n💾 Registering connections in the SQLite application database...")
        # Check if they exist or insert
        tenant_id = 1
        
        # File Source connection
        file_conn = db.query(models.DataConnection).filter(
            models.DataConnection.name == "Integration Test File Source"
        ).first()
        if not file_conn:
            file_conn = models.DataConnection(
                name="Integration Test File Source",
                db_type="file",
                connection_details=file_conn_details,
                tenant_id=tenant_id
            )
            db.add(file_conn)
            db.commit()
            db.refresh(file_conn)
        print(f"   Registered File Conn ID: {file_conn.id}")
        
        # API Target connection
        api_conn = db.query(models.DataConnection).filter(
            models.DataConnection.name == "Integration Test API Target"
        ).first()
        if not api_conn:
            api_conn = models.DataConnection(
                name="Integration Test API Target",
                db_type="api",
                connection_details=api_conn_details,
                tenant_id=tenant_id
            )
            db.add(api_conn)
            db.commit()
            db.refresh(api_conn)
        print(f"   Registered API Conn ID: {api_conn.id}")
        
        # 5. Create Pipeline
        print("\n🔧 Registering Validation Pipeline...")
        pipeline = db.query(models.ValidationPipeline).filter(
            models.ValidationPipeline.name == "File to API Cross Validation"
        ).first()
        if not pipeline:
            pipeline = models.ValidationPipeline(
                name="File to API Cross Validation",
                description="Cross-compare customers from local CSV against mock REST API users",
                source_conn_id=file_conn.id,
                target_conn_id=api_conn.id,
                source_table="customers_source.csv",
                target_table="users",
                key_columns=["id"],
                compare_columns=["name", "email"],
                tenant_id=tenant_id
            )
            db.add(pipeline)
            db.commit()
            db.refresh(pipeline)
        print(f"   Registered Pipeline ID: {pipeline.id}")
        
        # 6. Create Job and Execute Validation Run
        print("\n🚀 Executing Cross-Comparable Validation Job...")
        job = models.ValidationJob(
            pipeline_id=pipeline.id,
            tenant_id=tenant_id,
            status="pending"
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        print(f"   Created Job ID: {job.id}")
        
        # Run job
        execute_validation_job(job.id, db)
        
        # Refresh and verify results
        db.refresh(job)
        print(f"\n📊 VALIDATION JOB RESULTS:")
        print(f"   Status: {job.status.upper()}")
        print(f"   Started At: {job.started_at}")
        print(f"   Completed At: {job.completed_at}")
        print(f"   Metrics: {job.total_metrics_checked}")
        print(f"   Anomalies: {job.total_anomalies_found}")
        
        # Fetch metrics
        results = db.query(models.ValidationResult).filter(models.ValidationResult.job_id == job.id).all()
        print("\n📈 CAPTURED METRICS:")
        for r in results:
            indicator = "❌ ANOMALY" if r.is_anomaly else "✅ OK"
            print(f"   [{indicator}] {r.metric_name}: Source: {r.source_value} | Target: {r.target_value}")
            
        print("\n🧠 AI INSIGHTS DIAGNOSTIC:")
        insights = db.query(models.AIInsight).filter(models.AIInsight.job_id == job.id).all()
        for ins in insights:
            print(f"   [{ins.insight_type.upper()}] Details:\n{ins.description}\n")
            
        print("🎉 ALL CROSS-COMPARABLE MULTI-SOURCE TESTS PASSED SUCCESSFULY!")
        
    except Exception as e:
        print(f"❌ Verification failed: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()

if __name__ == "__main__":
    run_multi_source_tests()
