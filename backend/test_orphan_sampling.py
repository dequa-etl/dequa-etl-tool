import sys
import os
import sqlite3
import logging

# Set up paths
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from app.services.hash_recon import run_tiered_hash_recon
from app.services.validation_engine import _duckdb_full_recon

def setup_test_databases(src_path="test_src.db", tgt_path="test_tgt.db"):
    """Create file-based SQLite tables with intentional orphans on both sides."""
    if os.path.exists(src_path):
        try: os.remove(src_path)
        except Exception: pass
    if os.path.exists(tgt_path):
        try: os.remove(tgt_path)
        except Exception: pass
        
    src_conn = sqlite3.connect(src_path)
    tgt_conn = sqlite3.connect(tgt_path)
    
    # Register MD5 custom function to support simulated cross-db hash recon
    import hashlib
    def md5_fn(val):
        if val is None:
            return "d41d8cd98f00b204e9800998ecf8427e"
        return hashlib.md5(str(val).encode("utf-8")).hexdigest()
    
    src_conn.create_function("MD5", 1, md5_fn)
    tgt_conn.create_function("MD5", 1, md5_fn)
    
    src_cur = src_conn.cursor()
    tgt_cur = tgt_conn.cursor()
    
    # Create tables
    src_cur.execute("CREATE TABLE t1 (id INTEGER PRIMARY KEY, val TEXT);")
    tgt_cur.execute("CREATE TABLE t2 (id INTEGER PRIMARY KEY, val TEXT);")
    
    # Seed data:
    # Key 1: Matches on both sides
    # Key 2: Present in Source, missing in Target (Orphan in Source / Missing in Target)
    # Key 3: Present in Target, missing in Source (Orphan in Target / Missing in Source)
    # Key 4: Matches key, but value differs (Value Mismatch)
    src_cur.execute("INSERT INTO t1 VALUES (1, 'match');")
    src_cur.execute("INSERT INTO t1 VALUES (2, 'src_only');")
    src_cur.execute("INSERT INTO t1 VALUES (4, 'value_src');")
    
    tgt_cur.execute("INSERT INTO t2 VALUES (1, 'match');")
    tgt_cur.execute("INSERT INTO t2 VALUES (3, 'tgt_only');")
    tgt_cur.execute("INSERT INTO t2 VALUES (4, 'value_tgt');")
    
    src_conn.commit()
    tgt_conn.commit()
    
    return src_conn, tgt_conn

def test_hash_recon():
    print("🧪 Running 3-Tier Hash Engine Orphan Verification...")
    src_path = "test_src.db"
    tgt_path = "test_tgt.db"
    src_conn, tgt_conn = setup_test_databases(src_path, tgt_path)
    
    # Mock parameters
    anomalies = []
    mismatch_samples = []
    results = []
    
    def mock_log(msg):
        print(f"   [LOG] {msg}")
        
    def mock_add_result(**kwargs):
        results.append(kwargs)
        
    # We wrap the sqlite connection into a mock SQLAlchemy-like engine for the test
    class MockEngine:
        def __init__(self, conn):
            self.conn = conn
        def connect(self):
            class MockConnection:
                def __init__(self, conn):
                    self.conn = conn
                def execute(self, stmt):
                    sql = stmt.text if hasattr(stmt, "text") else str(stmt)
                    # Simple dialect adapter for standard test SQL
                    sql = sql.replace('"', '').replace('`', '')
                    cur = self.conn.cursor()
                    cur.execute(sql)
                    class MockResult:
                        def fetchone(self):
                            return cur.fetchone()
                        def fetchall(self):
                            return cur.fetchall()
                        def fetchmany(self, size):
                            return cur.fetchmany(size)
                    return MockResult()
                def __enter__(self):
                    return self
                def __exit__(self, *args):
                    pass
            return MockConnection(self.conn)
            
    src_eng = MockEngine(src_conn)
    tgt_eng = MockEngine(tgt_conn)
    
    # Execute tiered hash reconciliation
    run_tiered_hash_recon(
        src_engine=src_eng,
        tgt_engine=tgt_eng,
        src_table="t1",
        tgt_table="t2",
        src_type="sqlite",
        tgt_type="postgresql", # Mismatched types forces Cross-DB Tier 3 path, bypassing offline DuckDB install limitations
        src_conn_details={"database": src_path},
        tgt_conn_details={"database": tgt_path},
        key_cols=["id"],
        compare_cols=["val"],
        src_count=3,
        tgt_count=3,
        src_schema_cols=["id", "val"],
        tgt_schema_cols=["id", "val"],
        anomalies=anomalies,
        mismatch_samples=mismatch_samples,
        log=mock_log,
        add_result=mock_add_result,
        job_id=1,
        n_partitions=10 # Use 10 partitions for quick in-memory test
    )
    
    # Assertions
    print("\n   Captured Anomalies:")
    for a in anomalies:
        print(f"   - {a}")
        
    print("\n   Captured Mismatch Samples:")
    for m in mismatch_samples:
        print(f"   - {m}")
        
    orphan_source_keys = [m["key"] for m in mismatch_samples if m["type"] == "Orphan In Source"]
    orphan_target_keys = [m["key"] for m in mismatch_samples if m["type"] == "Orphan In Target"]
    value_mismatches = [m["key"] for m in mismatch_samples if m["type"] == "Value Mismatch"]
    
    src_conn.close()
    tgt_conn.close()
    if os.path.exists(src_path):
        try: os.remove(src_path)
        except Exception: pass
    if os.path.exists(tgt_path):
        try: os.remove(tgt_path)
        except Exception: pass
        
    assert "2" in orphan_source_keys, "Should capture Key 2 as Orphan In Source"
    assert "3" in orphan_target_keys, "Should capture Key 3 as Orphan In Target"
    assert "4" in value_mismatches, "Should capture Key 4 as Value Mismatch"
    
    print("✅ 3-Tier Hash Engine verification PASSED successfully!")

def test_duckdb_recon():
    print("\n🧪 Running DuckDB Full Reconciliation Orphan Verification...")
    src_path = "test_src_ddb.db"
    tgt_path = "test_tgt_ddb.db"
    src_conn, tgt_conn = setup_test_databases(src_path, tgt_path)
    
    # Mock parameters
    anomalies = []
    mismatch_samples = []
    results = []
    
    def mock_log(msg):
        print(f"   [LOG] {msg}")
        
    def mock_add_result(**kwargs):
        results.append(kwargs)
        
    class MockEngine:
        def __init__(self, conn):
            self.conn = conn
        def connect(self):
            class MockConnection:
                def __init__(self, conn):
                    self.conn = conn
                def execute(self, stmt):
                    sql = stmt.text if hasattr(stmt, "text") else str(stmt)
                    sql = sql.replace('"', '').replace('`', '')
                    cur = self.conn.cursor()
                    cur.execute(sql)
                    class MockResult:
                        def fetchone(self):
                            return cur.fetchone()
                        def fetchall(self):
                            return cur.fetchall()
                        def fetchmany(self, size):
                            return cur.fetchmany(size)
                    return MockResult()
                def __enter__(self):
                    return self
                def __exit__(self, *args):
                    pass
            return MockConnection(self.conn)
            
    src_eng = MockEngine(src_conn)
    tgt_eng = MockEngine(tgt_conn)
    
    _duckdb_full_recon(
        src_engine=src_eng,
        tgt_engine=tgt_eng,
        src_table="t1",
        tgt_table="t2",
        src_type="sqlite",
        tgt_type="sqlite",
        key_cols=["id"],
        compare_cols=["val"],
        src_count=3,
        tgt_count=3,
        anomalies=anomalies,
        mismatch_samples=mismatch_samples,
        log=mock_log,
        add_result=mock_add_result,
        job_id=2
    )
    
    # Assertions
    print("\n   Captured Anomalies:")
    for a in anomalies:
        print(f"   - {a}")
        
    print("\n   Captured Mismatch Samples:")
    for m in mismatch_samples:
        print(f"   - {m}")
        
    orphan_source_keys = [m["key"] for m in mismatch_samples if m["type"] == "Orphan In Source"]
    orphan_target_keys = [m["key"] for m in mismatch_samples if m["type"] == "Orphan In Target"]
    value_mismatches = [m["key"] for m in mismatch_samples if m["type"] == "Value Mismatch"]
    
    src_conn.close()
    tgt_conn.close()
    if os.path.exists(src_path):
        try: os.remove(src_path)
        except Exception: pass
    if os.path.exists(tgt_path):
        try: os.remove(tgt_path)
        except Exception: pass
        
    assert "2" in orphan_source_keys, "Should capture Key 2 as Orphan In Source"
    assert "3" in orphan_target_keys, "Should capture Key 3 as Orphan In Target"
    assert "4" in value_mismatches, "Should capture Key 4 as Value Mismatch"
    
    print("✅ DuckDB Engine verification PASSED successfully!")

if __name__ == "__main__":
    test_hash_recon()
    test_duckdb_recon()
