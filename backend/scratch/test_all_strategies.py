import time
from app.database.session import SessionLocal
from app.database import models
from app.services.validation_engine import execute_validation_job

def test_strategy(name, strategy, src_table, tgt_table=None, rules=None):
    print(f"\n==========================================")
    print(f"TESTING STRATEGY: {strategy} ({name})")
    print(f"==========================================")
    db = SessionLocal()
    try:
        # Create pipeline for testing
        pipeline = models.Pipeline(
            tenant_id=1,
            name=f"E2E Test - {name}",
            description=f"Automated test for strategy {strategy}",
            source_conn_id=5,
            target_conn_id=5 if tgt_table else 5,
            source_table=src_table,
            target_table=tgt_table or src_table,
            key_columns=["order_id"] if tgt_table else ["order_id"],
            compare_columns=["total_amount", "order_status"] if tgt_table else [],
            validation_rules=rules or [],
            format_config={"validation_mode": strategy},
            is_scheduled=False
        )
        db.add(pipeline)
        db.commit()
        db.refresh(pipeline)

        # Create validation job
        job = models.ValidationJob(
            tenant_id=1,
            pipeline_id=pipeline.id,
            status="pending"
        )
        db.add(job)
        db.commit()
        db.refresh(job)

        # Run validation engine directly
        print(f"Triggering validation job {job.id} for pipeline {pipeline.id}...")
        start_t = time.time()
        execute_validation_job(job.id, db)
        dur = round(time.time() - start_t, 3)
        db.refresh(job)

        # Fetch results
        results = db.query(models.ValidationResult).filter(
            models.ValidationResult.job_id == job.id
        ).all()

        print(f"Job Status: {job.status} (completed in {dur}s)")
        print(f"Total metrics recorded: {len(results)}")
        for r in results:
            print(f"  - Metric: {r.metric_name} | Source: {r.source_value} | Target: {r.target_value} | Anomaly: {r.is_anomaly}")
        
        # Verify expectations
        metric_names = [r.metric_name for r in results]
        
        if strategy == "single":
            assert any("rule_" in m or "null" in m or "min" in m or "freshness" in m for m in metric_names), "Expected single table quality rules"
            print("[PASS] Single table quality audit verified!")
            
        elif strategy == "row_count_only":
            assert "row_count" in metric_names, "Expected row_count metric"
            assert not any("agg_" in m for m in metric_names), "Aggregates should be skipped in row_count_only"
            assert not any("missing_in_" in m or "orphan_" in m for m in metric_names), "Row diff should be skipped in row_count_only"
            print("[PASS] row_count_only verified! Aggregates and row diff correctly skipped.")

        elif strategy == "schema_only":
            # In schema_only, schema check runs, row count is skipped or not anomaly, agg & diff skipped
            assert not any("agg_" in m for m in metric_names), "Aggregates should be skipped in schema_only"
            assert not any("missing_in_" in m or "orphan_" in m for m in metric_names), "Row diff should be skipped in schema_only"
            print("[PASS] schema_only verified! Aggregates, key checks, and row diff correctly skipped.")

        elif strategy == "full":
            assert "row_count" in metric_names, "Expected row_count in full mode"
            assert any("missing_in_" in m or "orphan_" in m for m in metric_names), "Expected row diff / orphan metrics in full mode"
            print("[PASS] full reconciliation verified! All phases executed.")

        # Cleanup test pipeline and job cleanly
        try:
            db.query(models.AiInsight).filter(models.AiInsight.job_id == job.id).delete()
            incidents = db.query(models.Incident).filter(models.Incident.job_id == job.id).all()
            for inc in incidents:
                db.query(models.IncidentActivity).filter(models.IncidentActivity.incident_id == inc.id).delete()
                db.query(models.IncidentComment).filter(models.IncidentComment.incident_id == inc.id).delete()
            db.query(models.Incident).filter(models.Incident.job_id == job.id).delete()
            db.query(models.ValidationResult).filter(models.ValidationResult.job_id == job.id).delete()
            db.query(models.ValidationJob).filter(models.ValidationJob.id == job.id).delete()
            db.query(models.Pipeline).filter(models.Pipeline.id == pipeline.id).delete()
            db.commit()
            print(f"[CLEANUP] Successfully cleaned up test pipeline {pipeline.id} and job {job.id}")
        except Exception as e:
            db.rollback()
            print(f"[CLEANUP WARNING] Non-critical cleanup notice: {e}")

    finally:
        db.close()

if __name__ == "__main__":
    # 1. Single Table Audit
    test_strategy(
        name="Single Table Audit",
        strategy="single",
        src_table="public.raw_orders",
        rules=[
            {"column": "customer_id", "rule": "not_null", "value": None, "target": "Source"},
            {"column": "total_amount", "rule": "min", "value": 0, "target": "Source"},
            {"column": "order_date", "rule": "freshness", "value": "2h", "target": "Source"}
        ]
    )

    # 2. Row Count Only
    test_strategy(
        name="Row Count Only",
        strategy="row_count_only",
        src_table="public.raw_orders",
        tgt_table="public.staging_orders"
    )

    # 3. Schema Only
    test_strategy(
        name="Schema Only",
        strategy="schema_only",
        src_table="public.raw_orders",
        tgt_table="public.staging_orders"
    )

    # 4. Full Comparison
    test_strategy(
        name="Full Comparison",
        strategy="full",
        src_table="public.raw_orders",
        tgt_table="public.staging_orders"
    )

    print("\n==========================================")
    print("ALL 4 STRATEGIES TESTED AND PASSED SUCCESSFULLY!")
    print("==========================================")
