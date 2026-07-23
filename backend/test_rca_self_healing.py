"""
Unit Tests for Phase 16 Autonomous RCA Agent, GitOps Correlator, and SQL Patch Generator
"""

import pytest
from app.services.ai_rca_service import rca_engine
from app.services.gitops_correlator import gitops_correlator
from app.agents.patch_generator import patch_generator


def test_ai_rca_lineage_traversal():
    lineage_nodes = [{"id": "stg_customers"}, {"id": "dim_customers"}]
    lineage_edges = [{"source": "stg_customers", "target": "dim_customers"}]
    job_history = [
        {"table": "stg_customers", "status": "FAIL", "mismatch_count": 45},
        {"table": "dim_customers", "status": "FAIL", "mismatch_count": 45}
    ]

    res = rca_engine.analyze_failure(
        target_pipeline_id=1,
        target_table="dim_customers",
        lineage_nodes=lineage_nodes,
        lineage_edges=lineage_edges,
        recent_job_history=job_history
    )

    assert res["root_cause_node"] == "stg_customers"
    assert res["confidence_score"] == 0.95


def test_gitops_commit_correlator():
    fail_time = "2026-07-23T12:00:00Z"
    recent_commits = [
        {"hash": "abc1234", "author": "dev@company.com", "timestamp": "2026-07-23T11:45:00Z", "message": "Update customer schema"},
        {"hash": "old9999", "author": "dev@company.com", "timestamp": "2026-07-20T10:00:00Z", "message": "Older commit"}
    ]

    correlated = gitops_correlator.find_correlated_commits(fail_time, recent_commits, window_minutes=60)
    assert len(correlated) == 1
    assert correlated[0]["commit_hash"] == "abc1234"


def test_sql_patch_generator():
    res = patch_generator.generate_patch_sql(
        table_name="dim_customers",
        violated_rules=["not_null(email)", "min_value(age, 0)"]
    )

    assert "UPDATE dim_customers SET email = 'UNKNOWN' WHERE email IS NULL;" in res["patch_sql"]
    assert "UPDATE dim_customers SET age = 0 WHERE age < 0;" in res["patch_sql"]
    assert res["queries_count"] == 2
