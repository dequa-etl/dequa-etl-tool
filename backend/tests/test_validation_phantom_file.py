"""Regression test: file-connection validation must NOT fabricate demo data.

The validation engine's pandas file path must raise FileNotFoundError for a
missing source/target file instead of generating "Admin User / admin@dequa.com"
sample rows, writing them to disk, and passing the run. The production routing
only sends REST-API connections down the pandas path, so this test temporarily
widens ``_FILE_API`` to include ``file`` to exercise the exact code that used
to fabricate data.
"""

import os
import uuid

import pytest

import app.services.validation_engine as ve
from app.database import models
from app.database.session import SessionLocal, engine

# Ensure schema exists in the throwaway test DB (app.main normally does this).
models.Base.metadata.create_all(bind=engine)


@pytest.fixture()
def file_folder(tmp_path, monkeypatch):
    folder = tmp_path / "files"
    folder.mkdir()
    monkeypatch.setenv("UPLOAD_BASE_DIR", str(tmp_path))
    return folder


def _build_job(db, folder, tenant_id):
    src_conn = models.DataConnection(
        name=f"Phantom Src {uuid.uuid4().hex[:6]}",
        db_type="file",
        connection_details={"folder_path": "files"},
        tenant_id=tenant_id,
    )
    tgt_conn = models.DataConnection(
        name=f"Phantom Tgt {uuid.uuid4().hex[:6]}",
        db_type="file",
        connection_details={"folder_path": "files"},
        tenant_id=tenant_id,
    )
    db.add_all([src_conn, tgt_conn])
    db.commit()
    db.refresh(src_conn)
    db.refresh(tgt_conn)

    pipeline = models.Pipeline(
        name=f"Phantom File Pipeline {uuid.uuid4().hex[:6]}",
        source_conn_id=src_conn.id,
        target_conn_id=tgt_conn.id,
        source_table="orders.csv",
        target_table="customers.csv",
        key_columns=["id"],
        compare_columns=["name"],
        tenant_id=tenant_id,
    )
    db.add(pipeline)
    db.commit()
    db.refresh(pipeline)

    job = models.ValidationJob(
        pipeline_id=pipeline.id,
        tenant_id=tenant_id,
        status="pending",
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return job, src_conn, tgt_conn, pipeline


def test_missing_file_connection_file_fails_without_phantom_data(file_folder, monkeypatch):
    """A missing target file must fail the job and must not write sample rows."""
    monkeypatch.setattr(ve, "_FILE_API", {"api", "file"})  # force the pandas file path

    db = SessionLocal()
    tenant = models.Tenant(name=f"Phantom Tenant {uuid.uuid4().hex[:6]}")
    db.add(tenant)
    db.commit()
    db.refresh(tenant)
    job, src_conn, tgt_conn, pipeline = _build_job(db, file_folder, tenant.id)
    try:
        ve.execute_validation_job(job.id, db)
        db.refresh(job)

        assert job.status == "failed", job.status
        assert job.ai_root_cause_analysis, "expected a root-cause message on the job"
        assert "not found" in job.ai_root_cause_analysis.lower(), job.ai_root_cause_analysis
        assert "Upload the file or create it first" in job.ai_root_cause_analysis

        # Nothing may have been fabricated on disk.
        assert os.listdir(file_folder) == [], os.listdir(file_folder)
    finally:
        db.query(models.ValidationJob).filter(models.ValidationJob.id == job.id).delete()
        db.query(models.Pipeline).filter(models.Pipeline.id == pipeline.id).delete()
        db.query(models.DataConnection).filter(
            models.DataConnection.id.in_([src_conn.id, tgt_conn.id])
        ).delete()
        db.query(models.Tenant).filter(models.Tenant.id == tenant.id).delete()
        db.commit()
        db.close()


def test_missing_file_connection_folder_fails_with_actionable_message(file_folder, monkeypatch):
    """A file connection pointing at a non-existent folder raises a clean error."""
    monkeypatch.setattr(ve, "_FILE_API", {"api", "file"})

    db = SessionLocal()
    tenant = models.Tenant(name=f"Phantom Folder Tenant {uuid.uuid4().hex[:6]}")
    db.add(tenant)
    db.commit()
    db.refresh(tenant)
    src_conn = models.DataConnection(
        name=f"Phantom Folder Src {uuid.uuid4().hex[:6]}",
        db_type="file",
        connection_details={"folder_path": "does-not-exist"},
        tenant_id=tenant.id,
    )
    tgt_conn = models.DataConnection(
        name=f"Phantom Folder Tgt {uuid.uuid4().hex[:6]}",
        db_type="file",
        connection_details={"folder_path": "does-not-exist"},
        tenant_id=tenant.id,
    )
    db.add_all([src_conn, tgt_conn])
    db.commit()
    db.refresh(src_conn)
    db.refresh(tgt_conn)
    pipeline = models.Pipeline(
        name=f"Phantom Folder Pipeline {uuid.uuid4().hex[:6]}",
        source_conn_id=src_conn.id,
        target_conn_id=tgt_conn.id,
        source_table="orders.csv",
        target_table="customers.csv",
        key_columns=["id"],
        tenant_id=tenant.id,
    )
    db.add(pipeline)
    db.commit()
    db.refresh(pipeline)
    job = models.ValidationJob(pipeline_id=pipeline.id, tenant_id=tenant.id, status="pending")
    db.add(job)
    db.commit()
    db.refresh(job)
    try:
        ve.execute_validation_job(job.id, db)
        db.refresh(job)

        assert job.status == "failed", job.status
        assert "does not exist" in job.ai_root_cause_analysis.lower(), job.ai_root_cause_analysis
        assert "UPLOAD_BASE_DIR" in job.ai_root_cause_analysis, job.ai_root_cause_analysis
    finally:
        db.query(models.ValidationJob).filter(models.ValidationJob.id == job.id).delete()
        db.query(models.Pipeline).filter(models.Pipeline.id == pipeline.id).delete()
        db.query(models.DataConnection).filter(
            models.DataConnection.id.in_([src_conn.id, tgt_conn.id])
        ).delete()
        db.query(models.Tenant).filter(models.Tenant.id == tenant.id).delete()
        db.commit()
        db.close()