"""Phase 10 smoke tests — runs without backend deps installed.

Stubs sqlalchemy/app.database so the pure-logic services can be exercised
outside the Docker environment. Run: python scratch/verify_phase10.py
"""
import sys, types, json
from datetime import datetime, timedelta

sys.path.insert(0, ".")

# ── stub sqlalchemy + models for mismatch_advisor / anomaly_detection ──────
sqlalchemy = types.ModuleType("sqlalchemy")
orm = types.ModuleType("sqlalchemy.orm")
orm.Session = object
sqlalchemy.orm = orm
sys.modules.setdefault("sqlalchemy", sqlalchemy)
sys.modules.setdefault("sqlalchemy.orm", orm)

app_pkg = types.ModuleType("app"); app_pkg.__path__ = ["app"]
db_pkg = types.ModuleType("app.database"); db_pkg.__path__ = ["app/database"]
models_stub = types.ModuleType("app.database.models")


class _Col:  # placeholder ORM column: supports ==, .isnot(), .desc(), .in_()
    def __eq__(self, other): return True
    def __hash__(self): return 0
    def isnot(self, other): return True
    def desc(self): return self
    def in_(self, other): return True


class _Stub:  # placeholder ORM classes
    pipeline_id = _Col()
    started_at = _Col()
    completed_at = _Col()
    status = _Col()
    key_value = _Col()
    column_name = _Col()


models_stub.ValidationJob = _Stub
models_stub.AcknowledgedAnomaly = _Stub
db_pkg.models = models_stub
sys.modules["app"] = app_pkg
sys.modules["app.database"] = db_pkg
sys.modules["app.database.models"] = models_stub

failures = []


def check(name, cond, detail=""):
    status = "PASS" if cond else "FAIL"
    print(f"{status}  {name}" + (f"  [{detail}]" if detail and not cond else ""))
    if not cond:
        failures.append(name)


# ═══ AT2/AT3/AT4/AT5/AT11 — test_advisor (stdlib only) ═════════════════════
import importlib.util
spec = importlib.util.spec_from_file_location("test_advisor", "app/services/test_advisor.py")
ta = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ta)

profile = {
    "table": "BRONZE_SALES",
    "total_rows": 10500,
    "sampled_rows": 5000,
    "columns": [
        {"name": "id", "inferred_type": "numeric", "null_count": 0, "null_percent": 0.0,
         "distinct_count": 5000, "is_unique": True, "min": 1, "max": 10500, "negative_count": 0,
         "is_low_cardinality": False},
        {"name": "amount", "inferred_type": "numeric", "null_count": 12, "null_percent": 0.24,
         "distinct_count": 4710, "is_unique": False, "min": 0.5, "max": 9500.45, "negative_count": 0,
         "is_low_cardinality": False},
        {"name": "status", "inferred_type": "string", "null_count": 55, "null_percent": 1.1,
         "distinct_count": 4, "is_unique": False, "is_low_cardinality": True,
         "top_values": [{"value": "active", "count": 2900}, {"value": "inactive", "count": 1200}]},
        {"name": "email", "inferred_type": "string", "semantic_type": "email", "null_count": 80,
         "null_percent": 1.6, "distinct_count": 4880, "is_unique": False, "is_low_cardinality": False},
    ],
}

rules = ta.suggest_rules_from_profile(profile)
kinds = {(r["column"], r["rule"]) for r in rules}
check("AT2 not_null on id", ("id", "not_null") in kinds)
check("AT2 unique on id", ("id", "unique") in kinds)
check("AT2 min_value>=0 on amount", ("amount", "min_value") in kinds)
check("AT2 accepted-values regex on status", ("status", "regex") in kinds)
check("AT2 email format regex", ("email", "regex") in kinds)
check("AT2 no not_null on nullable amount", ("amount", "not_null") not in kinds)

cols = ["id", "amount", "status", "order_date", "email"]
r = ta.compile_nl_rule_deterministic("amount should never be negative", cols)
check("AT3 negative→min_value 0", r["rule"] == "min_value" and r["value"] == 0 and r["column"] == "amount", json.dumps(r))
r = ta.compile_nl_rule_deterministic("email must not be null", cols)
check("AT3 not null", r["rule"] == "not_null" and r["column"] == "email", json.dumps(r))
r = ta.compile_nl_rule_deterministic("id must be unique", cols)
check("AT3 unique", r["rule"] == "unique" and r["column"] == "id", json.dumps(r))
r = ta.compile_nl_rule_deterministic("amount should be between 0 and 10000", cols)
check("AT3 between→custom_sql", r["rule"] == "custom_sql" and "10000" in r["sql"], json.dumps(r))
r = ta.compile_nl_rule_deterministic("status must be one of (active, inactive, pending)", cols)
check("AT3 one-of→regex", r["rule"] == "regex" and "active" in str(r["value"]), json.dumps(r))
r = ta.compile_nl_rule_deterministic("order_date must be updated within 24 hours", cols)
check("AT3 freshness", r["rule"] == "freshness" and r["value"] == 24, json.dumps(r))

yml = ta.generate_dbt_tests(profile)
check("AT4 dbt yml has model", "- name: bronze_sales" in yml)
check("AT4 dbt yml has not_null", "- not_null" in yml)
check("AT4 dbt yml has accepted_values", "accepted_values" in yml)
check("AT4 dbt yml has range", "dbt_utils.accepted_range" in yml)

contract = ta.draft_contract_yaml(profile, "sales-recon")
check("AT5 contract has name", "name: sales-recon-contract" in contract)
check("AT5 contract has required cols", "- name: id" in contract and "unique: true" in contract)
check("AT5 contract has range", "range: [0.5," in contract)

synth = ta.generate_synthetic_rows(profile, 30)
check("AT11 row count", synth["row_count"] == 30)
check("AT11 unique keys", len({r["id"] for r in synth["rows"]}) == 30)
check("AT11 csv header", synth["csv"].splitlines()[0] == "id,amount,status,email")
check("AT11 inserts", synth["insert_sql"].count("INSERT INTO BRONZE_SALES") == 30)
check("AT11 deterministic seed", ta.generate_synthetic_rows(profile, 5)["rows"] == ta.generate_synthetic_rows(profile, 5)["rows"])

# ═══ AT9 — mismatch_advisor.classify_pair ══════════════════════════════════
spec = importlib.util.spec_from_file_location("mismatch_advisor", "app/services/mismatch_advisor.py")
ma = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ma)

cases = [
    ("Active", "ACTIVE", "case", "F7"),
    ("  padded ", "padded", "whitespace", "F8"),
    ("01/15/2024", "2024-01-15", "date_format", "F1"),
    ("2024-01-15 09:30:00", "2024-01-15 00:00:00", "date_time_component", "F3"),
    ("$1,234.56", "1234.56", "currency_format", "F6"),
    ("1.234,56", "1,234.56", "decimal_locale", "F4"),
    ("2.00", "1.999999", "numeric_precision", "F5"),
    ("123", "123.0", "type_coercion", "F13"),
    ("N/A", "", "null_synonyms", "F9"),
    ("120.50", "98.10", "numeric_value", None),
    ("alice", "bob", "value_difference", None),
]
for sv, tv, expected_cause, expected_rule in cases:
    v = ma.classify_pair(sv, tv)
    check(f"AT9 classify {sv!r} vs {tv!r} → {expected_cause}",
          v["cause"] == expected_cause and v["f_rule"] == expected_rule,
          f"got {v['cause']}/{v['f_rule']}")

samples = [
    {"type": "Value Mismatch", "key": "1", "column": "date", "source_value": "01/15/2024", "target_value": "2024-01-15"},
    {"type": "Value Mismatch", "key": "2", "column": "date", "source_value": "02/20/2024", "target_value": "2024-02-20"},
    {"type": "Value Mismatch", "key": "3", "column": "status", "source_value": "Active", "target_value": "ACTIVE"},
    {"type": "Value Mismatch", "key": "4", "column": "amount", "source_value": "120.50", "target_value": "98.10"},
    {"type": "Orphan In Source", "key": "5"},
]
analysis = ma.analyze_mismatch_samples(samples)
check("AT9 analyzed only value mismatches", analysis["total_samples_analyzed"] == 4)
check("AT9 fixable count", analysis["formatting_fixable"] == 3, str(analysis["formatting_fixable"]))
check("AT9 top cluster is date", analysis["clusters"][0]["column"] == "date" and analysis["clusters"][0]["count"] == 2)
check("AT9 patch contains date + status", set(analysis["format_config_patch"]["columns"].keys()) == {"date", "status"})

# ═══ AT10 — score_known_anomalies with a fake DB session ═══════════════════
class FakeAck:
    def __init__(self, key, col, reason=None):
        self.key_value, self.column_name, self.reason = key, col, reason


class FakeQuery:
    def __init__(self, items): self.items = items
    def filter(self, *a, **k): return self
    def all(self): return self.items


class FakeDB:
    def __init__(self, items): self.items = items
    def query(self, *a): return FakeQuery(self.items)


acks = [FakeAck("3", "status", "known casing issue"), FakeAck("9", "amount"), FakeAck("10", "amount"), FakeAck("11", "amount")]
fp = ma.score_known_anomalies(FakeDB(acks), 1, samples)
check("AT10 exact match found", any(s["match_type"] == "exact" and s["key"] == "3" for s in fp["scored"]))
check("AT10 column pattern found", any(s["match_type"] == "column_pattern" and s["column"] == "amount" for s in fp["scored"]))

# ═══ AT6/AT8/AT12 — anomaly_detection ══════════════════════════════════════
spec = importlib.util.spec_from_file_location("anomaly_detection", "app/services/anomaly_detection.py")
ad = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ad)

hist = {
    "row_count": [(1000.0, d % 7) for d in range(12)],
    "null_count_email": [(10.0, d % 7) for d in range(12)],
    "distinct_count_id": [(1000.0, d % 7) for d in range(12)],
}
corr = ad.AnomalyDetector.detect_correlation_anomalies(hist, {"row_count": 1400, "null_count_email": 12, "distinct_count_id": 1005})
check("AT8 duplicate inflation flagged", any("duplicate-load" in a["reason"] for a in corr), str(corr))
corr2 = ad.AnomalyDetector.detect_correlation_anomalies(hist, {"row_count": 1000, "null_count_email": 60, "distinct_count_id": 1000})
check("AT8 null-rate inflation flagged", any("null rate" in a["reason"] for a in corr2), str(corr2))
corr3 = ad.AnomalyDetector.detect_correlation_anomalies(hist, {"row_count": 1010, "null_count_email": 10, "distinct_count_id": 1010})
check("AT8 healthy run not flagged", corr3 == [], str(corr3))


class FakeJob:
    def __init__(self, started_at, status="passed"):
        self.started_at, self.status = started_at, status


class FakeJobQuery(FakeQuery):
    def order_by(self, *a): return self
    def limit(self, n): return self


class FakeJobDB:
    def __init__(self, jobs): self.jobs = jobs
    def query(self, *a): return FakeJobQuery(self.jobs)


now = datetime.utcnow()
daily_jobs = [FakeJob(now - timedelta(days=i, hours=1)) for i in range(10)]
fc = ad.AnomalyDetector.forecast_freshness(FakeJobDB(daily_jobs), 1)
check("AT12 cadence ~1 day", abs(fc["median_interval_seconds"] - 86400) < 3600, str(fc["median_interval_seconds"]))
check("AT12 on schedule", fc["status"] in ("on_schedule", "at_risk"), fc["status"])

overdue_jobs = [FakeJob(now - timedelta(days=i + 5, hours=1)) for i in range(10)]
fc2 = ad.AnomalyDetector.forecast_freshness(FakeJobDB(overdue_jobs), 1)
check("AT12 overdue detected", fc2["status"] == "overdue" and fc2["breach_risk"] > 0.9, str(fc2["status"]))

fc3 = ad.AnomalyDetector.forecast_freshness(FakeJobDB(daily_jobs[:2]), 1)
check("AT12 insufficient history handled", fc3["status"] == "insufficient_history")

print()
if failures:
    print(f"{len(failures)} FAILURE(S): {failures}")
    sys.exit(1)
print("ALL PHASE 10 LOGIC TESTS PASSED")
