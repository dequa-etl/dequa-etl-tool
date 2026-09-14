"""
Test suite for CI/CD Quality Gate & Pull Request Linter Bot.
"""

from app.services.cicd_gate_service import cicd_gate_service


def test_evaluate_clean_pr():
    res = cicd_gate_service.evaluate_pr(
        pr_number=201,
        pr_title="feat: add user_tier column to mart_users",
        author="alice",
        modified_models=["mart_users"],
        schema_diffs=[
            {"model": "mart_users", "change": "ADD_COLUMN", "column": "user_tier", "type": "VARCHAR", "is_breaking": False}
        ]
    )
    assert res["pr_number"] == 201
    assert res["verdict"] == "PASSED"
    assert res["breaking_changes_count"] == 0
    assert "QUALITY GATE PASSED" in res["github_markdown_comment"]


def test_evaluate_breaking_pr():
    res = cicd_gate_service.evaluate_pr(
        pr_number=202,
        pr_title="refactor: drop customer_email",
        author="bob",
        modified_models=["mart_customers"],
        schema_diffs=[
            {"model": "mart_customers", "change": "DROP_COLUMN", "column": "customer_email", "type": "VARCHAR", "is_breaking": True}
        ]
    )
    assert res["pr_number"] == 202
    assert res["verdict"] == "BLOCKED"
    assert res["breaking_changes_count"] == 1
    assert "QUALITY GATE BLOCKED" in res["github_markdown_comment"]


def test_sample_runs_and_action_yaml():
    runs = cicd_gate_service.get_sample_runs()
    assert len(runs) >= 3

    yaml_text = cicd_gate_service.get_github_action_yaml()
    assert "name: Dequa ETL Quality Gate" in yaml_text
    assert "pull_request:" in yaml_text


if __name__ == "__main__":
    test_evaluate_clean_pr()
    test_evaluate_breaking_pr()
    test_sample_runs_and_action_yaml()
    print("All CI/CD Quality Gate tests passed successfully!")
