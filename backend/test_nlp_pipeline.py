import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), "app"))
sys.path.insert(0, os.path.dirname(__file__))

from app.database.session import SessionLocal
from app.services.nlp_service import suggest_pipeline_from_nlp

def test_nlp_pipeline_heuristics():
    db = SessionLocal()
    try:
        # Prompt 1: SQLite connection types, specific tables and columns
        prompt = "Create a validation pipeline from SQLite Bronze Source to SQLite Gold Target for table BRONZE_SALES and GOLD_SALES_AGG, join on id, check amount and date. Run this daily."
        suggestion = suggest_pipeline_from_nlp(db=db, tenant_id=1, prompt=prompt, provider="none")
        
        print("\n[Test 1 Suggestions]")
        print(f"Name: {suggestion.get('name')}")
        print(f"Source Connection ID: {suggestion.get('source_conn_id')}")
        print(f"Target Connection ID: {suggestion.get('target_conn_id')}")
        print(f"Source Table: {suggestion.get('source_table')}")
        print(f"Target Table: {suggestion.get('target_table')}")
        print(f"Key Columns: {suggestion.get('key_columns')}")
        print(f"Compare Columns: {suggestion.get('compare_columns')}")
        print(f"Is Scheduled: {suggestion.get('is_scheduled')}")
        print(f"Schedule Interval: {suggestion.get('schedule_interval')}")
        print(f"Validation Rules: {suggestion.get('validation_rules')}")
        
        assert suggestion.get("source_conn_id") == 1
        assert suggestion.get("target_conn_id") == 2
        assert suggestion.get("source_table") == "BRONZE_SALES"
        assert suggestion.get("target_table") == "GOLD_SALES_AGG"
        assert "id" in suggestion.get("key_columns", [])
        assert "amount" in suggestion.get("compare_columns", [])
        
        # Prompt 2: Incremental matching with custom checks
        prompt2 = "Setup delta validation for customers joining on customer_id, checking email and status. Add null checks and row counts, run hourly."
        suggestion2 = suggest_pipeline_from_nlp(db=db, tenant_id=1, prompt=prompt2, provider="none")

        
        print("\n[Test 2 Suggestions]")
        print(f"Name: {suggestion2.get('name')}")
        print(f"Source Table: {suggestion2.get('source_table')}")
        print(f"Target Table: {suggestion2.get('target_table')}")
        print(f"Key Columns: {suggestion2.get('key_columns')}")
        print(f"Compare Columns: {suggestion2.get('compare_columns')}")
        print(f"Is Scheduled: {suggestion2.get('is_scheduled')}")
        print(f"Schedule Interval: {suggestion2.get('schedule_interval')}")
        print(f"Validation Rules: {suggestion2.get('validation_rules')}")
        print(f"Is Incremental: {suggestion2.get('is_incremental')}")
        print(f"Watermark Column: {suggestion2.get('watermark_column')}")
        
        assert "customer_id" in suggestion2.get("key_columns", [])
        assert "email" in suggestion2.get("compare_columns", [])
        assert suggestion2.get("is_scheduled") is True
        assert suggestion2.get("schedule_interval") == "0 * * * *"
        assert suggestion2.get("is_incremental") is True
        
        print("\n✅ NLP Pipeline Heuristics verified successfully!")
        
    finally:
        db.close()

if __name__ == "__main__":
    test_nlp_pipeline_heuristics()
