"""
Adversarial empirical stress tests for cicd_gate_service.get_sample_runs().

Covers:
- Mock databases with 0, 1, 2, 3, and 10 contracts
- Direct PR number collision scenarios (fallback vs DB contracts)
- Null and edge-case contract attributes (None dataset_name, None updated_at, special chars)
- DB query exception handling and fallback resilience
- Dictionary key validation and type conformance against PROJECT.md contract
- PR number uniqueness across all scenarios
- Minimum length assertion (len(runs) >= 3)
- Repeated invocation idempotency and template immutability
"""

import pytest
from datetime import datetime
from unittest.mock import MagicMock, patch
from typing import List, Optional

from app.services.cicd_gate_service import cicd_gate_service

REQUIRED_KEYS = {
    "pr_number": int,
    "pr_title": str,
    "author": str,
    "branch": str,
    "status": str,
    "dqs_score": (int, float),
    "breaking_changes_count": int,
    "assertions_evaluated": int,
    "duration_sec": (int, float),
    "timestamp": str,
    "block_reason": (str, type(None)),
}

VALID_STATUSES = {"PASSED", "BLOCKED", "WARNING"}


class MockContract:
    """Mock DataContract entity matching models.DataContract attributes."""
    def __init__(
        self,
        contract_id: int,
        dataset_name: Optional[str] = "orders.fact_orders",
        owner_team: Optional[str] = "data_eng",
        version: Optional[str] = "1.0.0",
        status: Optional[str] = "active",
        updated_at: Optional[datetime] = None,
    ):
        self.id = contract_id
        self.dataset_name = dataset_name
        self.owner_team = owner_team
        self.version = version
        self.status = status
        self.updated_at = updated_at


def _mock_db_with_contracts(contracts: List[MockContract]):
    """Creates a mock DB session returning the given contracts for order_by().limit().all()."""
    mock_db = MagicMock()
    mock_query = MagicMock()
    mock_order = MagicMock()
    mock_limit = MagicMock()

    mock_db.query.return_value = mock_query
    mock_query.order_by.return_value = mock_order
    # Simulates query limit(5)
    mock_order.limit.side_effect = lambda n: mock_limit
    mock_limit.all.return_value = contracts[:5]

    return mock_db


def assert_run_contract_compliance(runs: List[dict]):
    """Verifies that all runs satisfy the interface contract defined in PROJECT.md."""
    assert len(runs) >= 3, f"Expected at least 3 runs, got {len(runs)}"

    # PR uniqueness check
    pr_numbers = [r["pr_number"] for r in runs]
    assert len(pr_numbers) == len(set(pr_numbers)), f"Duplicate PR numbers found: {pr_numbers}"

    # Schema keys and types check
    for idx, run in enumerate(runs):
        for key, expected_type in REQUIRED_KEYS.items():
            assert key in run, f"Run #{idx} missing required key '{key}'"
            assert isinstance(run[key], expected_type), (
                f"Run #{idx} key '{key}' has invalid type {type(run[key])}, expected {expected_type}"
            )

        assert run["status"] in VALID_STATUSES, f"Invalid status: {run['status']}"

        # Timestamp must be valid ISO 8601
        try:
            parsed_dt = datetime.fromisoformat(run["timestamp"])
            assert parsed_dt is not None
        except Exception as e:
            pytest.fail(f"Run #{idx} timestamp '{run['timestamp']}' is not valid ISO 8601: {e}")

        # Block reason consistency
        if run["status"] == "BLOCKED":
            assert run["block_reason"] is not None and len(run["block_reason"]) > 0
        elif run["status"] == "PASSED":
            assert run["block_reason"] is None


@pytest.mark.parametrize("contract_count", [0, 1, 2, 3, 10])
def test_sample_runs_contract_counts(contract_count: int):
    """Stress test with 0, 1, 2, 3, and 10 contracts in DB."""
    mock_contracts = [
        MockContract(
            contract_id=i + 1,
            dataset_name=f"dataset_domain.table_{i}",
            owner_team=f"team_{i}",
            version=f"1.{i}.0",
            status="deprecated" if i % 2 == 1 else "active",
            updated_at=datetime(2026, 9, 20, 12, i, 0)
        )
        for i in range(contract_count)
    ]

    mock_db = _mock_db_with_contracts(mock_contracts)

    with patch("app.services.cicd_gate_service.get_db_session", return_value=mock_db):
        runs = cicd_gate_service.get_sample_runs()

    assert_run_contract_compliance(runs)

    if contract_count == 0:
        assert len(runs) == 3
    elif contract_count in (1, 2):
        assert len(runs) == 3
    elif contract_count == 3:
        assert len(runs) == 3
    elif contract_count == 10:
        # Implementation has .limit(5)
        assert len(runs) == 5

    mock_db.close.assert_called_once()


@pytest.mark.parametrize("collision_ids", [
    [2],             # Collides with fallback 142 -> fallback must shift to 143 or 144
    [3],             # Collides with fallback 143
    [4],             # Collides with fallback 144
    [2, 3],          # Collides with fallback 142 & 143 -> fallback must shift to 144
    [2, 4],          # Collides with fallback 142 & 144
    [3, 4],          # Collides with fallback 143 & 144
    [2, 3, 4],       # Matches all 3 fallback PRs, but len >= 3 so no fallback needed
    [1, 2],          # DB PRs: 141, 142 -> fallback 142 must shift to 143
    [2, 3, 5],       # 3 contracts, no collision with fallback needed
    [4, 5],          # 2 contracts: PR 144, 145 -> fallback 142 used directly
])
def test_pr_number_collision_stress(collision_ids: List[int]):
    """Tests PR collision avoidance when DB contract IDs match fallback PR templates (142, 143, 144)."""
    mock_contracts = [
        MockContract(contract_id=cid, dataset_name=f"analytics.t_{cid}")
        for cid in collision_ids
    ]
    mock_db = _mock_db_with_contracts(mock_contracts)

    with patch("app.services.cicd_gate_service.get_db_session", return_value=mock_db):
        runs = cicd_gate_service.get_sample_runs()

    assert_run_contract_compliance(runs)


def test_contract_with_null_and_boundary_fields():
    """Adversarially inject contracts with missing/None attributes and special characters."""
    adversarial_contracts = [
        # Contract with all optional fields None
        MockContract(contract_id=1, dataset_name=None, owner_team=None, version=None, status=None, updated_at=None),
        # Contract with complex dotted dataset name and whitespace
        MockContract(contract_id=2, dataset_name="eu.gdpr.user_pii.events.v2", owner_team="security-ops", version="0.0.1-alpha", status="deprecated"),
    ]
    mock_db = _mock_db_with_contracts(adversarial_contracts)

    with patch("app.services.cicd_gate_service.get_db_session", return_value=mock_db):
        runs = cicd_gate_service.get_sample_runs()

    assert_run_contract_compliance(runs)

    # First run: dataset_name was None -> fallback to "dataset"
    assert runs[0]["branch"] == "feature/dataset"
    assert runs[0]["author"] == "data_eng_team"
    assert runs[0]["status"] == "PASSED"

    # Second run: deprecated -> BLOCKED
    assert runs[1]["status"] == "BLOCKED"
    assert "violates production data contract v0.0.1-alpha" in runs[1]["block_reason"]
    assert runs[1]["branch"] == "feature/eu-gdpr-user_pii-events-v2"

    # Third run is padded fallback
    assert len(runs) >= 3


def test_db_exception_fallback_resilience():
    """Verify that if the database raises an unexpected error, fallback runs are still returned gracefully."""
    mock_db = MagicMock()
    mock_db.query.side_effect = RuntimeError("Database connection pool exhausted")

    with patch("app.services.cicd_gate_service.get_db_session", return_value=mock_db):
        runs = cicd_gate_service.get_sample_runs()

    assert_run_contract_compliance(runs)
    assert len(runs) == 3
    # Session must still be closed cleanly
    mock_db.close.assert_called_once()


def test_repeated_calls_immutability():
    """Verify that calling get_sample_runs repeatedly does not corrupt or mutate fallback templates."""
    # Run 1: 1 contract with id=2 (causes fallback 142 to shift)
    mock_db1 = _mock_db_with_contracts([MockContract(contract_id=2)])
    with patch("app.services.cicd_gate_service.get_db_session", return_value=mock_db1):
        runs1 = cicd_gate_service.get_sample_runs()
    assert_run_contract_compliance(runs1)

    # Run 2: 0 contracts (fallback templates must start cleanly at 142, 143, 144)
    mock_db2 = _mock_db_with_contracts([])
    with patch("app.services.cicd_gate_service.get_db_session", return_value=mock_db2):
        runs2 = cicd_gate_service.get_sample_runs()
    assert_run_contract_compliance(runs2)

    pr_numbers2 = [r["pr_number"] for r in runs2]
    assert pr_numbers2 == [142, 143, 144], f"Fallback templates mutated across calls: {pr_numbers2}"


def test_live_database_sample_runs():
    """Empirically test cicd_gate_service.get_sample_runs() against the actual live database."""
    runs = cicd_gate_service.get_sample_runs()
    assert_run_contract_compliance(runs)
