"""
AI Synthetic Test Data & Chaos Engineering API Endpoints
"""

from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Body
from app.services.synthetic_data_service import synthetic_data_service
from app.api.deps import get_current_user_flexible

router = APIRouter()


@router.get("/presets", summary="Get domain preset schemas for synthetic data generation")
async def get_presets(
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Returns pre-built schemas for E-commerce, Banking, Healthcare, and SaaS."""
    return {"presets": synthetic_data_service.PRESETS}


@router.post("/generate", summary="Generate realistic synthetic records")
async def generate_dataset(
    payload: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Generates synthetic dataset from schema or preset name."""
    preset_name = payload.get("preset")
    schema = payload.get("schema")
    num_rows = int(payload.get("num_rows", 50))
    seed = payload.get("seed")

    if not schema and preset_name in synthetic_data_service.PRESETS:
        schema = synthetic_data_service.PRESETS[preset_name]
    elif not schema:
        schema = synthetic_data_service.PRESETS["ecommerce"]

    records = synthetic_data_service.generate_dataset(schema, num_rows=num_rows, seed=seed)
    return {
        "dataset": records,
        "rows_count": len(records),
        "schema": schema
    }


@router.post("/inject-chaos", summary="Inject chaos mutations into dataset")
async def inject_chaos(
    payload: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Applies chaos engineering recipes (null spikes, drift, outliers) to dataset."""
    dataset = payload.get("dataset", [])
    recipe = payload.get("recipe", {})

    if not dataset:
        # Fallback to generating a base dataset if empty
        dataset = synthetic_data_service.generate_dataset(
            synthetic_data_service.PRESETS["ecommerce"], num_rows=50
        )

    return synthetic_data_service.apply_chaos_mutations(dataset, recipe)
