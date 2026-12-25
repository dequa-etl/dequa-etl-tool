import threading
import time
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api import deps
from app.database import models
from app.database.session import get_db
from app.schemas import core as schemas
from app.services.model_eval_service import model_eval_service, validate_custom_url

router = APIRouter()

# ---------------------------------------------------------------------------
# Per-tenant rate limits. Each /evaluate and /compare can trigger paid live LLM
# calls, so a single tenant cannot burst the provider / exhaust the shared
# evaluation executor.
# ---------------------------------------------------------------------------
_EVALUATE_LIMIT = (60.0, 10)  # window seconds, max requests
_COMPARE_LIMIT = (60.0, 5)

_evaluate_rate_store: dict = defaultdict(list)
_evaluate_rate_lock = threading.Lock()
_compare_rate_store: dict = defaultdict(list)
_compare_rate_lock = threading.Lock()


def _enforce_rate_limit(store, lock, tenant_id, window, max_requests, label):
    now = time.time()
    with lock:
        store[tenant_id] = [t for t in store[tenant_id] if now - t < window]
        if len(store[tenant_id]) >= max_requests:
            raise HTTPException(
                status_code=429,
                detail=(
                    f"Too many {label} requests. Rate limit is {max_requests} "
                    f"requests per {int(window)}s per tenant."
                ),
            )
        store[tenant_id].append(now)


def rate_limit_evaluate(current_user: models.User = Depends(deps.get_current_active_user)):
    _enforce_rate_limit(
        _evaluate_rate_store, _evaluate_rate_lock, current_user.tenant_id,
        *_EVALUATE_LIMIT, label="model evaluation",
    )


def rate_limit_compare(current_user: models.User = Depends(deps.get_current_active_user)):
    _enforce_rate_limit(
        _compare_rate_store, _compare_rate_lock, current_user.tenant_id,
        *_COMPARE_LIMIT, label="model comparison",
    )


def reset_rate_limits() -> None:
    """Clear in-memory rate-limit state (used by tests for isolation)."""
    with _evaluate_rate_lock:
        _evaluate_rate_store.clear()
    with _compare_rate_lock:
        _compare_rate_store.clear()


def _validation_error_422(exc: ValueError) -> HTTPException:
    """Map a service validation failure to a clear 422 (unprocessable entity)."""
    return HTTPException(status_code=422, detail=str(exc))


@router.post("/evaluate", response_model=schemas.ModelEvaluateResponse)
def evaluate_model(
    req: schemas.ModelEvaluateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
    _rl=Depends(rate_limit_evaluate),
):
    """Evaluate a single model against the golden set (or a caller-supplied set)."""
    try:
        # SSRF guard: reject non-https / private / unresolvable custom_url before
        # any live LLM call (the service re-validates as defense-in-depth).
        validate_custom_url(req.custom_url)
        return model_eval_service.evaluate_model(
            provider_key=req.provider_key,
            model=req.model,
            custom_url=req.custom_url,
            cases=[c.model_dump() for c in req.cases] if req.cases else None,
            db=db,
            tenant_id=current_user.tenant_id,
        )
    except ValueError as exc:
        raise _validation_error_422(exc)


@router.post("/compare", response_model=schemas.ModelCompareResponse)
def compare_models(
    req: schemas.ModelCompareRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.require_data_engineer),
    _rl=Depends(rate_limit_compare),
):
    """Compare 2+ models side-by-side on the same golden set."""
    try:
        for spec in req.models:
            validate_custom_url(spec.custom_url)
        return model_eval_service.compare_models(
            model_specs=[m.model_dump() for m in req.models],
            cases=[c.model_dump() for c in req.cases] if req.cases else None,
            db=db,
            tenant_id=current_user.tenant_id,
        )
    except ValueError as exc:
        raise _validation_error_422(exc)


@router.get("/summary", response_model=schemas.ModelEvalSummaryResponse)
def get_model_eval_summary(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Overall status: configured models, last run, and in-memory history."""
    return model_eval_service.get_summary(db=db, tenant_id=current_user.tenant_id)
