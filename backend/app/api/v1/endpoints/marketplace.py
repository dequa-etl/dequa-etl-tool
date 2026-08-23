"""
P11-7: Validation Marketplace — industry-specific validation template packs.
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import List, Optional

from app.api.deps import get_current_user
from app.database import models

router = APIRouter()


class ApplyPackRequest(BaseModel):
    pipeline_id: int
    replace: bool = False
    column_names: Optional[List[str]] = None


@router.get("/packs")
def list_packs(_auth=Depends(get_current_user)):
    """P11-7: List all available validation template packs."""
    from app.services.marketplace_service import list_packs
    return {"status": "success", "packs": list_packs()}


@router.get("/packs/{pack_id}")
def get_pack(pack_id: str, _auth=Depends(get_current_user)):
    """P11-7: Get a single pack with full rule list."""
    from app.services.marketplace_service import get_pack
    pack = get_pack(pack_id)
    if not pack:
        raise HTTPException(status_code=404, detail=f"Pack '{pack_id}' not found")
    return {"status": "success", "pack": pack}


@router.get("/recommend")
def recommend_pack(
    column_names: str = "",
    _auth=Depends(get_current_user),
):
    """P11-7: Recommend the best-fit pack for a given comma-separated list of column names."""
    from app.services.marketplace_service import recommend_pack, list_packs, get_pack
    cols = [c.strip() for c in column_names.split(",") if c.strip()]
    pack_id = recommend_pack(cols)
    pack = get_pack(pack_id) if pack_id else None
    return {
        "status": "success",
        "recommended_pack_id": pack_id,
        "recommended_pack": {k: v for k, v in (pack or {}).items() if k != "rules"} if pack else None,
        "match_columns": cols,
    }


@router.post("/packs/{pack_id}/apply")
def apply_pack(
    pack_id: str,
    req: ApplyPackRequest,
    current_user=Depends(get_current_user),
):
    """P11-7: Merge a pack's rules into a pipeline's existing validation_rules."""
    from app.services.marketplace_service import apply_pack_to_pipeline, get_pack
    from app.database.session import SessionLocal

    pack = get_pack(pack_id)
    if not pack:
        raise HTTPException(status_code=404, detail=f"Pack '{pack_id}' not found")

    db = SessionLocal()
    try:
        pipeline = db.query(models.Pipeline).filter(models.Pipeline.id == req.pipeline_id).first()
        if not pipeline:
            raise HTTPException(status_code=404, detail="Pipeline not found")

        from app.api.deps import require_tenant_access
        require_tenant_access(pipeline.tenant_id, current_user)

        result = apply_pack_to_pipeline(
            pack_id=pack_id,
            existing_rules=pipeline.validation_rules,
            replace=req.replace,
        )

        pipeline.validation_rules = result["merged_rules"]
        db.commit()
        db.refresh(pipeline)
    finally:
        db.close()

    return {
        "status": "success",
        "pipeline_id": req.pipeline_id,
        "pack_name": result["pack_name"],
        "added_count": result["added_count"],
        "skipped_count": result["skipped_count"],
        "total_rules": len(result["merged_rules"]),
    }
