"""
V2 — Statistical Anomaly Detection: E2E Test
=============================================
Tests both z_score and iqr validation rules using the Pandas in-memory path
(no external database required — works standalone in WSL/CI).

Run with:
    cd /mnt/d/AI-Agent/etl_agent_saas
    PYTHONPATH=/mnt/d/AI-Agent/etl_agent_saas/backend backend/venv/bin/python backend/test_statistical_anomaly.py
"""

import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__)))

import pandas as pd

# ─────────────────────────────────────────────
# Direct import of the pandas check helper
# ─────────────────────────────────────────────
from app.services.validation_engine import _run_pandas_checks


# ─────────────────────────────────────────────
# Lightweight stubs
# ─────────────────────────────────────────────
class FakePipeline:
    def __init__(self, rules):
        self.validation_rules = rules


PASSED = []
FAILED = []

def _test(name: str, cond: bool):
    if cond:
        PASSED.append(name)
        print(f"  ✅  {name}")
    else:
        FAILED.append(name)
        print(f"  ❌  {name}")


# ─────────────────────────────────────────────
# Helper: run checks and capture results
# ─────────────────────────────────────────────
def run_checks(df_source, df_target, key_cols, compare_cols, rules):
    anomalies     = []
    mismatch_samp = []
    results       = []

    def log(msg):
        print(f"    [log] {msg}")

    def add_result(**kwargs):
        results.append(kwargs)

    pipeline = FakePipeline(rules)

    _run_pandas_checks(
        job_id=0, tenant_id=1, pipeline=pipeline, db=None,
        df_source=df_source, df_target=df_target,
        key_cols=key_cols, compare_cols=compare_cols,
        anomalies=anomalies, mismatch_samples=mismatch_samp,
        log=log, add_result=add_result,
    )
    return anomalies, mismatch_samp, results


# ─────────────────────────────────────────────
# Dataset
# ─────────────────────────────────────────────
# Normal values clustered around 100, with two obvious outliers: 900 and -700
NORMAL_VALS = [98, 101, 99, 102, 100, 103, 97, 101, 100, 99,
               98, 102, 100, 101, 99, 100, 98, 103, 101, 100]
OUTLIERS    = [900, -700]

df_clean    = pd.DataFrame({"id": range(len(NORMAL_VALS)),   "amount": NORMAL_VALS})
df_with_out = pd.DataFrame({"id": range(len(NORMAL_VALS + OUTLIERS)), "amount": NORMAL_VALS + OUTLIERS})

KEY_COLS     = ["id"]
COMPARE_COLS = ["amount"]


# ─────────────────────────────────────────────────────────────────────────────
# Test 1: z_score — no outliers in clean data
# ─────────────────────────────────────────────────────────────────────────────
print("\n[Test 1] z_score: clean data should produce 0 anomalies")
rules = [{"column": "amount", "rule": "z_score", "value": "3", "target": "Source"}]
anomalies, _, results = run_checks(df_clean, df_clean, KEY_COLS, COMPARE_COLS, rules)

z_results = [r for r in results if "z_score" in r.get("metric_name", "")]
_test("z_score clean: result record created", len(z_results) == 1)
_test("z_score clean: no anomaly flagged", z_results[0]["is_anomaly"] is False)
_test("z_score clean: no anomaly messages", not any("z_score" in a for a in anomalies))


# ─────────────────────────────────────────────────────────────────────────────
# Test 2: z_score — outliers detected
# ─────────────────────────────────────────────────────────────────────────────
print("\n[Test 2] z_score: data with outliers → should flag anomaly")
anomalies, samp, results = run_checks(df_with_out, df_with_out, KEY_COLS, COMPARE_COLS, rules)

z_results = [r for r in results if "z_score" in r.get("metric_name", "")]
_test("z_score outlier: result record created", len(z_results) >= 1)
_test("z_score outlier: anomaly flagged", z_results[0]["is_anomaly"] is True)
_test("z_score outlier: anomaly message logged", any("z_score" in a or "outlier" in a.lower() for a in anomalies))
_test("z_score outlier: mismatch samples captured", len(samp) > 0)


# ─────────────────────────────────────────────────────────────────────────────
# Test 3: iqr — no outliers in clean data
# ─────────────────────────────────────────────────────────────────────────────
print("\n[Test 3] iqr: clean data should produce 0 anomalies")
rules_iqr = [{"column": "amount", "rule": "iqr", "value": "1.5", "target": "Source"}]
anomalies, _, results = run_checks(df_clean, df_clean, KEY_COLS, COMPARE_COLS, rules_iqr)

iqr_results = [r for r in results if "iqr" in r.get("metric_name", "")]
_test("iqr clean: result record created", len(iqr_results) == 1)
_test("iqr clean: no anomaly flagged", iqr_results[0]["is_anomaly"] is False)
_test("iqr clean: no anomaly messages", not any("iqr" in a.lower() for a in anomalies))


# ─────────────────────────────────────────────────────────────────────────────
# Test 4: iqr — outliers detected
# ─────────────────────────────────────────────────────────────────────────────
print("\n[Test 4] iqr: data with outliers → should flag anomaly")
anomalies, samp_iqr, results = run_checks(df_with_out, df_with_out, KEY_COLS, COMPARE_COLS, rules_iqr)

iqr_results = [r for r in results if "iqr" in r.get("metric_name", "")]
_test("iqr outlier: result record created", len(iqr_results) >= 1)
_test("iqr outlier: anomaly flagged", iqr_results[0]["is_anomaly"] is True)
_test("iqr outlier: anomaly message logged", any("iqr" in a.lower() or "outlier" in a.lower() for a in anomalies))
_test("iqr outlier: mismatch samples captured", len(samp_iqr) > 0)


# ─────────────────────────────────────────────────────────────────────────────
# Test 5: z_score default threshold (no value supplied → defaults to 3.0σ)
# ─────────────────────────────────────────────────────────────────────────────
print("\n[Test 5] z_score: default threshold (value=None) detects outliers")
rules_default = [{"column": "amount", "rule": "z_score", "target": "Source"}]   # no "value"
anomalies, _, results = run_checks(df_with_out, df_with_out, KEY_COLS, COMPARE_COLS, rules_default)
z_default = [r for r in results if "z_score" in r.get("metric_name", "")]
_test("z_score default threshold: anomaly still detected", z_default and z_default[0]["is_anomaly"] is True)


# ─────────────────────────────────────────────────────────────────────────────
# Test 6: iqr default fence (value=None → 1.5×)
# ─────────────────────────────────────────────────────────────────────────────
print("\n[Test 6] iqr: default fence (value=None) detects outliers")
rules_iqr_default = [{"column": "amount", "rule": "iqr", "target": "Source"}]
anomalies, _, results = run_checks(df_with_out, df_with_out, KEY_COLS, COMPARE_COLS, rules_iqr_default)
iqr_default = [r for r in results if "iqr" in r.get("metric_name", "")]
_test("iqr default fence: anomaly still detected", iqr_default and iqr_default[0]["is_anomaly"] is True)


# ─────────────────────────────────────────────────────────────────────────────
# Test 7: z_score on Target side
# ─────────────────────────────────────────────────────────────────────────────
print("\n[Test 7] z_score applied to Target side")
rules_tgt = [{"column": "amount", "rule": "z_score", "value": "3", "target": "Target"}]
anomalies, _, results = run_checks(df_clean, df_with_out, KEY_COLS, COMPARE_COLS, rules_tgt)
z_tgt = [r for r in results if "z_score" in r.get("metric_name", "") and "target" in r.get("metric_name", "")]
_test("z_score target side: result record created", len(z_tgt) == 1)
_test("z_score target side: anomaly flagged on target", z_tgt[0]["is_anomaly"] is True)


# ─────────────────────────────────────────────────────────────────────────────
# Test 8: iqr on Both sides
# ─────────────────────────────────────────────────────────────────────────────
print("\n[Test 8] iqr applied to Both sides")
rules_both = [{"column": "amount", "rule": "iqr", "value": "1.5", "target": "Both"}]
anomalies, _, results = run_checks(df_clean, df_with_out, KEY_COLS, COMPARE_COLS, rules_both)
iqr_both = [r for r in results if "iqr" in r.get("metric_name", "")]
_test("iqr both sides: two result records", len(iqr_both) == 2)
_test("iqr both sides: source clean = no anomaly", not iqr_both[0]["is_anomaly"])
_test("iqr both sides: target with outliers = anomaly", iqr_both[1]["is_anomaly"])


# ─────────────────────────────────────────────────────────────────────────────
# Summary
# ─────────────────────────────────────────────────────────────────────────────
total = len(PASSED) + len(FAILED)
print(f"\n{'='*55}")
print(f"V2 Statistical Anomaly Detection: {len(PASSED)}/{total} tests passed")
if FAILED:
    print("FAILED tests:")
    for f in FAILED:
        print(f"  - {f}")
    sys.exit(1)
else:
    print("All tests passed! ✅")
    sys.exit(0)
