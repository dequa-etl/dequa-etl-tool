"""
CI/CD Quality Gate & GitHub PR Linter API Endpoints
"""

from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Body
from app.services.cicd_gate_service import cicd_gate_service
from app.api.deps import get_current_user_flexible

router = APIRouter()


@router.get("/sample-runs", summary="Get recent CI/CD PR quality gate runs")
async def get_sample_runs(
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Returns list of evaluated PR check runs."""
    return {"runs": cicd_gate_service.get_sample_runs()}


@router.post("/evaluate-pr", summary="Evaluate PR modifications and generate review comment")
async def evaluate_pr(
    payload: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Evaluates PR schema modifications, checks contract violations, and synthesizes markdown."""
    pr_number = int(payload.get("pr_number", 101))
    pr_title = payload.get("pr_title", "feat: modify staging customer pipeline")
    author = payload.get("author", "developer")
    modified_models = payload.get("modified_models", ["stg_customers"])
    schema_diffs = payload.get("schema_diffs")
    min_pass_score = float(payload.get("min_pass_score", 85.0))

    return cicd_gate_service.evaluate_pr(
        pr_number=pr_number,
        pr_title=pr_title,
        author=author,
        modified_models=modified_models,
        schema_diffs=schema_diffs,
        min_pass_score=min_pass_score
    )


@router.get("/github-action-yaml", summary="Get copy-pasteable GitHub Actions workflow YAML")
async def get_github_action_yaml(
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Returns YAML workflow snippet for GitHub Actions."""
    return {"yaml_content": cicd_gate_service.get_github_action_yaml()}
