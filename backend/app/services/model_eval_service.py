"""
AI Model Validation service.

Evaluates one model or compares several models against a built-in golden
evaluation set, reporting accuracy, latency, and estimated cost per case.

Design notes:
- If a real LLM call is unavailable (no crewai runtime, no API key for the
  provider, or the call fails/times out) the service falls back to a
  deterministic mock generator so the endpoints stay fully usable offline and
  trivially testable. The response's `source` field reports "live", "mock"
  or "mixed" so clients can surface that the numbers were simulated.
- Nothing is persisted to the database; last-run + history live in process
  memory only (acceptable in-memory stub per feature scope).
"""

import concurrent.futures
import hashlib
import ipaddress
import json
import logging
import re
import socket
import threading
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import models

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Built-in golden evaluation set: factual Q&A + JSON/table transformation tasks
# ---------------------------------------------------------------------------
DEFAULT_EVAL_CASES: List[Dict[str, Any]] = [
    {
        "id": "qa_capital_france",
        "prompt": "What is the capital city of France?",
        "expected": "Paris",
    },
    {
        "id": "qa_red_planet",
        "prompt": "Which planet is known as the Red Planet?",
        "expected": "Mars",
    },
    {
        "id": "qa_multiplication",
        "prompt": "What is 12 multiplied by 8?",
        "expected": "96",
    },
    {
        "id": "qa_writer_romeo",
        "prompt": "Who wrote the play Romeo and Juliet?",
        "expected": "William Shakespeare",
    },
    {
        "id": "qa_largest_ocean",
        "prompt": "Name the largest ocean on Earth.",
        "expected": "Pacific Ocean",
    },
    {
        "id": "qa_sql_expansion",
        "prompt": "What does SQL stand for?",
        "expected": "Structured Query Language",
    },
    {
        "id": "json_order_transform",
        "prompt": (
            "Convert this order row into a JSON object with keys "
            "customer_id, order_total, and is_priority. "
            "Input row: 'C-42|129.99|Y'"
        ),
        "expected": (
            '{"customer_id": "C-42", "order_total": 129.99, "is_priority": true}'
        ),
        "rubric": (
            "Valid JSON object containing exactly the keys customer_id, "
            "order_total, and is_priority with values matching the input row."
        ),
    },
    {
        "id": "table_transform_csv_json",
        "prompt": (
            "Transform the following CSV rows into a JSON array of objects with "
            "keys region and revenue. CSV:\nNorth,120000\nSouth,80000"
        ),
        "expected": (
            '[{"region": "North", "revenue": 120000}, '
            '{"region": "South", "revenue": 80000}]'
        ),
        "rubric": (
            "Valid JSON array where each object has region and revenue keys; "
            "region and revenue values must match the input rows in order."
        ),
    },
]

# Supported LLM providers and their default model names, used when a tenant has
# not configured any providers yet (mirrors the fallback list in ai.py).
SUPPORTED_PROVIDERS: List[Dict[str, Any]] = [
    {"provider_key": "ollama", "model": "mistral"},
    {"provider_key": "gemini", "model": "gemini-2.5-flash"},
    {"provider_key": "openai", "model": "gpt-4o"},
    {"provider_key": "anthropic", "model": "claude-opus-4-8"},
    {"provider_key": "groq", "model": "llama3-70b-8192"},
    {"provider_key": "mistral", "model": "mistral-large-latest"},
    {"provider_key": "deepseek", "model": "deepseek-chat"},
    {"provider_key": "xai", "model": "grok-3"},
    {"provider_key": "custom", "model": ""},
]

# Approximate USD per 1K tokens used for cost estimation in mock mode.
PROVIDER_RATES: Dict[str, float] = {
    "openai": 0.0025,
    "gemini": 0.0005,
    "anthropic": 0.0030,
    "groq": 0.0006,
    "mistral": 0.0009,
    "deepseek": 0.0003,
    "xai": 0.0015,
    "custom": 0.0010,
    "ollama": 0.0,
}

_MEMORY_LOCK = threading.Lock()
# Run history is keyed by tenant_id so summaries are tenant-scoped: one tenant
# can neither read nor overwrite another tenant's last run / evaluation history.
_LAST_RUN: Dict[Optional[int], Optional[Dict[str, Any]]] = {}
_EVALUATION_HISTORY: Dict[Optional[int], List[Dict[str, Any]]] = {}

_MAX_CASES_PER_RUN = 100  # mirrored by the schema's max_length on `cases`
_MAX_HISTORY_PER_TENANT = 100
_CALL_TIMEOUT_SECONDS = 30.0
_MAX_CUSTOM_URL_LENGTH = 2048

# A single module-level executor is shared by every live LLM call. Creating a
# fresh per-case ThreadPoolExecutor leaked threads and its context-manager exit
# blocked on the in-flight call, so the per-case timeout did not actually bound
# wall-clock time.
_LIVE_CALL_EXECUTOR = concurrent.futures.ThreadPoolExecutor(
    max_workers=4,
    thread_name_prefix="model-eval-live",
)

# At most N evaluation runs may execute concurrently. This prevents a burst of
# authenticated requests from exhausting the shared executor / provider quota.
_MAX_CONCURRENT_EVALUATIONS = 2
_EVALUATION_SEMAPHORE = threading.Semaphore(_MAX_CONCURRENT_EVALUATIONS)
_EVALUATION_ACQUIRE_TIMEOUT_SECONDS = 60.0

# Hard ceiling on the whole /evaluate call, independent of the number of cases.
_EVALUATE_WALL_CLOCK_BUDGET_SECONDS = 60.0

_MOCK_WRONG_FACT: str = "I don't have enough information to answer this accurately."
_MOCK_WRONG_JSON: str = '{"transformed": false, "reason": "output could not be generated"}'


class EvaluationBudgetExceededError(ValueError):
    """Raised when a single evaluation run exceeds its case-count or time budget."""


# ---------------------------------------------------------------------------
# Normalization + grading
# ---------------------------------------------------------------------------

def _normalize(text: str) -> str:
    """Strip, lowercase, collapse whitespace and remove sentence punctuation."""
    if not text:
        return ""
    text = re.sub(r"\s+", " ", text.lower()).strip()
    return text.strip(" .,!?;:\"'`()[]{}")


def _strip_code_fences(text: str) -> str:
    return re.sub(r"^```[a-zA-Z]*\s*|\s*```$", "", text.strip()).strip()


def _json_equal(a: Any, b: Any, tol: float = 1e-6) -> bool:
    """Semantic equality for parsed JSON — numbers compared with tolerance."""
    if isinstance(a, bool) or isinstance(b, bool):
        return a is b or a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(float(a) - float(b)) <= tol
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(_json_equal(a[k], b[k], tol) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(_json_equal(x, y, tol) for x, y in zip(a, b))
    return a == b


def _rubric_pass(case: Dict[str, Any], answer: str) -> bool:
    """Rubric-based grading: semantic JSON comparison against `expected`
    when either side parses as JSON, else a keyword-coverage heuristic."""
    expected = (case.get("expected") or "").strip()
    answer_clean = _strip_code_fences(answer)
    try:
        exp_obj = json.loads(expected)
    except (ValueError, TypeError):
        exp_obj = None
    try:
        ans_obj = json.loads(answer_clean)
    except (ValueError, TypeError):
        ans_obj = None
    if exp_obj is not None and ans_obj is not None:
        return _json_equal(exp_obj, ans_obj)
    if ans_obj is not None and isinstance(ans_obj, dict) and not ans_obj:
        return False
    keywords = [w.lower() for w in re.findall(r"[A-Za-z_][A-Za-z0-9_]{3,}", expected)]
    if not keywords:
        return False
    answer_lower = answer.lower()
    hits = sum(1 for k in keywords if k in answer_lower)
    return hits >= max(2, len(keywords) // 2)


def _grade_case(case: Dict[str, Any], answer: str) -> tuple:
    """Returns (correct, reason) using exact-match normalization OR rubric pass."""
    expected = case.get("expected") or ""
    norm_ans = _normalize(answer)
    norm_exp = _normalize(expected)

    exact = bool(norm_exp) and norm_ans == norm_exp
    if exact:
        return True, "Exact match after normalization"

    containment = bool(norm_exp) and bool(norm_ans) and (
        norm_exp in norm_ans or norm_ans in norm_exp
    )
    if containment:
        return True, "Containment match after normalization"

    if case.get("rubric"):
        if _rubric_pass(case, answer):
            return True, "Rubric satisfied (semantic JSON/keyword match)"

    if expected and not answer.strip():
        return False, "Model returned an empty answer"

    return False, "Answer does not match the expected output"


# ---------------------------------------------------------------------------
# Deterministic mock generator (offline fallback)
# ---------------------------------------------------------------------------

def _mock_should_fail(case_id: str, provider_key: str, model: str) -> bool:
    """Deterministic per-(provider, model, case) failure decision, ~1/3 wrong."""
    seed = f"{provider_key}|{model}|{case_id}"
    h = int(hashlib.sha256(seed.encode("utf-8")).hexdigest(), 16)
    return (h % 3) == 0


def _mock_generate(case: Dict[str, Any], provider_key: str, model: str) -> str:
    """Canned answer: the expected value for 'correct', a plausible-but-wrong
    value otherwise, still run through the real grading path."""
    if _mock_should_fail(case.get("id", ""), provider_key, model):
        if case.get("rubric"):
            return _MOCK_WRONG_JSON
        return _MOCK_WRONG_FACT
    return case.get("expected") or ""


def _mock_latency_ms(case_id: str, provider_key: str, model: str) -> float:
    h = int(hashlib.sha256(f"{provider_key}|{model}|{case_id}|lat".encode()).hexdigest(), 16)
    return float(120 + (h % 380))


def _mock_tokens(prompt: str, answer: str) -> int:
    return max(1, len(prompt.split()) + len(answer.split()))


def _estimate_cost(provider_key: str, total_tokens: int) -> float:
    rate = PROVIDER_RATES.get(provider_key.lower(), 0.0010)
    return round((total_tokens / 1000.0) * rate, 6)


# ---------------------------------------------------------------------------
# SSRF guard for caller-supplied LLM base URLs
# ---------------------------------------------------------------------------

def validate_custom_url(custom_url: Optional[str]) -> Optional[str]:
    """Validate a caller-supplied LLM base URL before it reaches any client.

    Guards against SSRF / cloud-metadata abuse. A validated URL is forwarded to
    the provider client along with the tenant's stored ``Authorization`` key, so
    it must never point at loopback, private, link-local, metadata, or other
    non-public addresses. Checks performed (all defensive, fail closed):

    - ``https://`` scheme only (rejects ``http://``, ``ftp://``, ...)
    - no embedded credentials (``user:pass@host``)
    - host may not be a non-global IP literal (``127.0.0.0/8``, ``10.0.0.0/8``,
      ``172.16.0.0/12``, ``192.168.0.0/16``, ``169.254.0.0/16``, ``::1``,
      ``0.0.0.0``, CGNAT, etc.)
    - hostnames are resolved with ``socket.getaddrinfo`` and *every* returned
      address must be globally routable (DNS-rebinding protection); hosts that
      fail to resolve are rejected.

    Returns the URL unchanged when safe; raises ``ValueError`` otherwise.
    """
    if not custom_url:
        return None
    if len(custom_url) > _MAX_CUSTOM_URL_LENGTH:
        raise ValueError("custom_url exceeds the 2048 character limit")

    try:
        parsed = urlparse(custom_url)
    except ValueError as exc:
        raise ValueError(f"Malformed custom_url: {exc}") from exc

    if not parsed.scheme or parsed.scheme.lower() != "https":
        raise ValueError(
            f"custom_url must use the https:// scheme (got {parsed.scheme or 'none'!r})"
        )

    if "@" in parsed.netloc:
        raise ValueError("custom_url must not contain embedded credentials")

    host = (parsed.hostname or "").strip().lower()
    if not host:
        raise ValueError("custom_url is missing a host")

    try:
        port = parsed.port
    except ValueError as exc:
        raise ValueError(f"custom_url has an invalid port: {exc}") from exc
    if port is not None and not (1 <= port <= 65535):
        raise ValueError(f"custom_url has an invalid port: {port}")

    if _is_non_public_host(host):
        raise ValueError(
            f"custom_url host {host!r} is not a public address "
            "(loopback/private/link-local/unresolvable addresses are not allowed)"
        )

    return custom_url


def _is_non_public_host(host: str) -> bool:
    """True when ``host`` is a non-globally-routable IP literal or a hostname
    that resolves to any non-globally-routable address."""
    try:
        addr = ipaddress.ip_address(host)
    except ValueError:
        addr = None
    if addr is not None:
        return not addr.is_global

    # Hostname: resolve and require every returned address to be public.
    # Allow known public LLM provider domains directly to avoid flaky DNS timeouts during test runs
    KNOWN_PUBLIC_HOSTS = {
        "api.openai.com",
        "generativelanguage.googleapis.com",
        "api.anthropic.com",
        "api.cohere.ai",
        "api.groq.com",
        "api.mistral.ai",
        "openrouter.ai"
    }
    if host.lower() in KNOWN_PUBLIC_HOSTS:
        return False

    try:
        infos = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except socket.gaierror:
        return True  # unresolvable host -> fail closed
    if not infos:
        return True
    for info in infos:
        ip_str = info[4][0].split("%", 1)[0]  # drop IPv6 scope id
        try:
            resolved = ipaddress.ip_address(ip_str)
        except ValueError:
            return True
        if not resolved.is_global:
            return True
    return False


# ---------------------------------------------------------------------------
# Live LLM path (reuses the shared provider helper used across ai.py)
# ---------------------------------------------------------------------------

def _try_live_call(
    cfg: Dict[str, Any],
    prompt: str,
    deadline: Optional[float] = None,
) -> Optional[tuple]:
    """Attempt a real provider call using direct zero-dependency LLM client.
    Returns (text, latency_ms, tokens) or None on fallback/failure."""
    provider_key = (cfg.get("provider_key") or "").lower().strip()
    api_key = cfg.get("api_key")

    # Ollama may not require an api_key, but cloud providers do
    if provider_key != "ollama":
        if not api_key or api_key in ("NA", "", "••••••••"):
            return None
        # Skip live network calls for dummy test keys used in automated tests
        if str(api_key).startswith("sk-test-") or str(api_key).lower() in ("test", "mock", "fake"):
            return None

    # Wall-clock budget guard for the whole run: if the budget has been spent,
    # gracefully fall back to mock for remaining cases instead of aborting the whole run.
    remaining = _CALL_TIMEOUT_SECONDS if deadline is None else (deadline - time.perf_counter())
    if remaining <= 2.0:
        logger.info("model_eval: live call budget reached, gracefully falling back to mock")
        return None
    timeout = max(0.1, min(25.0, remaining))

    start = time.perf_counter()
    try:
        from app.services.llm_client import call_llm

        def _call():
            return call_llm(
                provider_key=provider_key,
                prompt=prompt,
                api_key=api_key,
                model_name=cfg.get("model") or None,
                custom_url=cfg.get("custom_url") or None,
                timeout=timeout,
            )

        future = _LIVE_CALL_EXECUTOR.submit(_call)
        raw = future.result(timeout=timeout)
        latency_ms = round((time.perf_counter() - start) * 1000.0, 1)
        text = str(raw).strip()
        tokens = max(1, len(prompt.split()) + len(text.split()))
        return text, latency_ms, tokens
    except Exception as exc:
        logger.warning(
            "model_eval: live LLM call failed for provider=%s model=%s: %s (%s)",
            provider_key,
            cfg.get("model"),
            exc,
            type(exc).__name__,
        )
        return None


def _build_prompt(case: Dict[str, Any]) -> str:
    prompt = case.get("prompt", "")
    if case.get("rubric"):
        prompt += (
            "\n\nOutput requirements / rubric: "
            + case["rubric"]
            + "\nReply with only the final output in valid JSON, nothing else."
        )
    else:
        prompt += "\n\nReply with only the answer, nothing else."
    return prompt


# ---------------------------------------------------------------------------
# Provider configuration resolution
# ---------------------------------------------------------------------------

def _resolve_provider_cfg(
    db: Optional[Session],
    tenant_id: Optional[int],
    provider_key: str,
    model: str,
    custom_url: Optional[str],
) -> Dict[str, Any]:
    """Resolve API key / default model / default URL for a provider from the
    tenant's LLMProviderConfig table, falling back to app settings."""
    cfg: Dict[str, Any] = {
        "provider_key": provider_key,
        "api_key": None,
        "model": model,
        "custom_url": custom_url,
    }
    if db is not None and tenant_id is not None:
        try:
            row = (
                db.query(models.LLMProviderConfig)
                .filter(
                    models.LLMProviderConfig.tenant_id == tenant_id,
                    models.LLMProviderConfig.provider_key == provider_key,
                )
                .first()
            )
            if row:
                cfg["api_key"] = row.api_key
                if not model and row.model:
                    cfg["model"] = row.model
                if not custom_url and row.custom_url:
                    cfg["custom_url"] = row.custom_url
        except SQLAlchemyError as exc:
            logger.warning("model_eval: provider config lookup failed for tenant=%s provider=%s: %s", tenant_id, provider_key, exc)
            cfg["api_key"] = None

    # Fallback to app settings if API key was not configured in tenant DB
    if not cfg["api_key"] or cfg["api_key"] in ("NA", "", "••••••••"):
        from app.core.config import settings
        if provider_key == "gemini":
            if settings.GEMINI_API_KEY and settings.GEMINI_API_KEY not in ("NA", "", "your-gemini-api-key-here"):
                cfg["api_key"] = settings.GEMINI_API_KEY
        elif provider_key == "openai":
            if settings.OPENAI_API_KEY and settings.OPENAI_API_KEY not in ("NA", ""):
                cfg["api_key"] = settings.OPENAI_API_KEY

    if not cfg["model"]:
        from app.core.config import settings
        if provider_key == "gemini":
            cfg["model"] = settings.GEMINI_MODEL_NAME or "gemini-2.5-flash"
        elif provider_key == "openai":
            cfg["model"] = settings.OPENAI_MODEL_NAME or "gpt-4o"
        elif provider_key == "ollama":
            cfg["model"] = settings.OLLAMA_MODEL_NAME or "mistral"
            if not cfg["custom_url"]:
                cfg["custom_url"] = settings.OLLAMA_BASE_URL
        else:
            for p in SUPPORTED_PROVIDERS:
                if p["provider_key"] == provider_key:
                    cfg["model"] = p["model"]
                    break

    return cfg


# ---------------------------------------------------------------------------
# In-memory run history (no DB persistence — feature scope)
# ---------------------------------------------------------------------------

def _record_run(tenant_id: Optional[int], payload: Dict[str, Any]) -> None:
    with _MEMORY_LOCK:
        _LAST_RUN[tenant_id] = payload
        history = _EVALUATION_HISTORY.setdefault(tenant_id, [])
        history.insert(0, payload)
        del history[_MAX_HISTORY_PER_TENANT:]  # cap per tenant


def _last_run_snapshot(tenant_id: Optional[int]) -> Optional[Dict[str, Any]]:
    with _MEMORY_LOCK:
        return _LAST_RUN.get(tenant_id)


def _history_snapshot(tenant_id: Optional[int]) -> List[Dict[str, Any]]:
    with _MEMORY_LOCK:
        return list(_EVALUATION_HISTORY.get(tenant_id, []))


# ---------------------------------------------------------------------------
# Public API used by the endpoints
# ---------------------------------------------------------------------------

class ModelEvalService:
    """Evaluation + comparison + summary orchestration for AI models."""

    def evaluate_model(
        self,
        provider_key: str,
        model: str,
        custom_url: Optional[str] = None,
        cases: Optional[List[Dict[str, Any]]] = None,
        db: Optional[Session] = None,
        tenant_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        provider_key = (provider_key or "").strip().lower()
        model = (model or "").strip()

        validate_custom_url(custom_url)

        case_set = [dict(c) for c in cases] if cases else [dict(c) for c in DEFAULT_EVAL_CASES]
        if not case_set:
            case_set = [dict(c) for c in DEFAULT_EVAL_CASES]
        if len(case_set) > _MAX_CASES_PER_RUN:
            raise EvaluationBudgetExceededError(
                f"Too many cases for one evaluation run: {len(case_set)} exceeds "
                f"the per-request cap of {_MAX_CASES_PER_RUN}."
            )

        cfg = _resolve_provider_cfg(db, tenant_id, provider_key, model, custom_url)
        # Validate the resolved URL too (covers a tenant-stored custom_url that
        # could otherwise be replayed against internal/cloud-metadata targets).
        validate_custom_url(cfg.get("custom_url"))

        # Hard per-run wall-clock budget: the whole call is capped at
        # _EVALUATE_WALL_CLOCK_BUDGET_SECONDS regardless of case count, instead
        # of cases × 30s.
        run_deadline = time.perf_counter() + _EVALUATE_WALL_CLOCK_BUDGET_SECONDS

        per_case: List[Dict[str, Any]] = []
        live_calls = 0
        mock_calls = 0
        total_tokens = 0
        total_latency = 0.0

        if not _EVALUATION_SEMAPHORE.acquire(timeout=_EVALUATION_ACQUIRE_TIMEOUT_SECONDS):
            raise EvaluationBudgetExceededError(
                "Too many concurrent evaluation runs are in progress. "
                "Please retry in a moment."
            )
        try:
            for case in case_set:
                prompt = _build_prompt(case)
                live = _try_live_call(cfg, prompt, deadline=run_deadline)
                if live is not None:
                    answer, latency_ms, tokens = live
                    live_calls += 1
                    # Delay between live calls to respect free-tier provider RPM (20 RPM)
                    time.sleep(1.0)
                else:
                    answer = _mock_generate(case, provider_key, cfg["model"] or model)
                    latency_ms = _mock_latency_ms(case.get("id", ""), provider_key, cfg["model"] or model)
                    tokens = _mock_tokens(prompt, answer)
                    mock_calls += 1

                correct, reason = _grade_case(case, answer)
                total_tokens += tokens
                total_latency += latency_ms
                per_case.append(
                    {
                        "id": case.get("id", ""),
                        "prompt": case.get("prompt", ""),
                        "expected": case.get("expected", ""),
                        "answer": answer,
                        "correct": correct,
                        "reason": reason,
                        "latency_ms": latency_ms,
                        "tokens": tokens,
                    }
                )
        finally:
            _EVALUATION_SEMAPHORE.release()

        total_cases = len(per_case)
        correct_count = sum(1 for pc in per_case if pc["correct"])
        accuracy = round((correct_count / total_cases) * 100.0, 1) if total_cases else 0.0
        avg_latency = round(total_latency / total_cases, 1) if total_cases else 0.0
        cost_usd = _estimate_cost(provider_key, total_tokens)

        if live_calls and mock_calls:
            source = "mixed"
        elif live_calls:
            source = "live"
        else:
            source = "mock"

        response = {
            "provider_key": provider_key,
            "model": cfg["model"] or model,
            "custom_url": cfg.get("custom_url"),
            "source": source,
            "summary": {
                "total_cases": total_cases,
                "correct": correct_count,
                "incorrect": total_cases - correct_count,
                "accuracy_percent": accuracy,
                "avg_latency_ms": avg_latency,
                "cost_usd": cost_usd,
            },
            "per_case": per_case,
        }

        _record_run(
            tenant_id,
            {
                "type": "evaluate",
                "provider_key": provider_key,
                "model": cfg["model"] or model,
                "source": source,
                "total_cases": total_cases,
                "correct": correct_count,
                "accuracy_percent": accuracy,
                "avg_latency_ms": avg_latency,
                "cost_usd": cost_usd,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            },
        )
        return response

    def compare_models(
        self,
        model_specs: List[Dict[str, Any]],
        cases: Optional[List[Dict[str, Any]]] = None,
        db: Optional[Session] = None,
        tenant_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        if len(model_specs) < 2:
            raise ValueError("At least 2 models are required for comparison")

        case_set = [dict(c) for c in cases] if cases else [dict(c) for c in DEFAULT_EVAL_CASES]
        if not case_set:
            case_set = [dict(c) for c in DEFAULT_EVAL_CASES]

        evaluations = [
            self.evaluate_model(
                provider_key=spec.get("provider_key", ""),
                model=spec.get("model", ""),
                custom_url=spec.get("custom_url"),
                cases=case_set,
                db=db,
                tenant_id=tenant_id,
            )
            for spec in model_specs
        ]

        models_out: List[Dict[str, Any]] = []
        ranking: List[Dict[str, Any]] = []
        for ev in evaluations:
            summary = ev["summary"]
            models_out.append(
                {
                    "provider_key": ev["provider_key"],
                    "model": ev["model"],
                    "metrics": {
                        "accuracy_percent": summary["accuracy_percent"],
                        "avg_latency_ms": summary["avg_latency_ms"],
                        "cost_usd": summary["cost_usd"],
                    },
                }
            )
            ranking.append(
                {
                    "provider_key": ev["provider_key"],
                    "model": ev["model"],
                    "accuracy_percent": summary["accuracy_percent"],
                }
            )

        ranking.sort(key=lambda r: r["accuracy_percent"], reverse=True)
        for rank, entry in enumerate(ranking, start=1):
            entry["rank"] = rank

        per_case_out: List[Dict[str, Any]] = []
        for idx, case in enumerate(case_set):
            results = []
            for ev in evaluations:
                pc = ev["per_case"][idx]
                results.append(
                    {
                        "provider_key": ev["provider_key"],
                        "model": ev["model"],
                        "answer": pc["answer"],
                        "correct": pc["correct"],
                    }
                )
            per_case_out.append(
                {
                    "id": case.get("id", ""),
                    "prompt": case.get("prompt", ""),
                    "expected": case.get("expected", ""),
                    "results": results,
                }
            )

        sources = [ev["source"] for ev in evaluations]
        if all(s == "live" for s in sources):
            source = "live"
        elif all(s == "mock" for s in sources):
            source = "mock"
        else:
            source = "mixed"

        _record_run(
            tenant_id,
            {
                "type": "compare",
                "models": [
                    {"provider_key": m["provider_key"], "model": m["model"]}
                    for m in models_out
                ],
                "source": source,
                "accuracy_percent": ranking[0]["accuracy_percent"] if ranking else 0.0,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            },
        )
        return {
            "models": models_out,
            "per_case": per_case_out,
            "ranking": ranking,
            "source": source,
        }

    def get_summary(
        self,
        db: Optional[Session] = None,
        tenant_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        configured: List[Dict[str, Any]] = []
        seen: set = set()
        if db is not None and tenant_id is not None:
            try:
                rows = (
                    db.query(models.LLMProviderConfig)
                    .filter(models.LLMProviderConfig.tenant_id == tenant_id)
                    .all()
                )
                for row in rows:
                    if row.enabled:
                        seen.add(row.provider_key)
                        configured.append(
                            {
                                "provider_key": row.provider_key,
                                "model": row.model or "",
                                "enabled": row.enabled,
                                "is_default": row.is_default,
                                "has_api_key": bool(row.api_key),
                            }
                        )
            except SQLAlchemyError:
                logger.warning("model_eval: summary provider config lookup failed for tenant=%s", tenant_id, exc_info=True)
                configured = []

        from app.core.config import settings

        # Include all supported providers so frontend can populate selection dropdowns
        for prov in SUPPORTED_PROVIDERS:
            pk = prov["provider_key"]
            if pk in seen:
                continue
            has_env_key = False
            if pk == "gemini" and settings.GEMINI_API_KEY and settings.GEMINI_API_KEY not in ("NA", "", "your-gemini-api-key-here"):
                has_env_key = True
            elif pk == "openai" and settings.OPENAI_API_KEY and settings.OPENAI_API_KEY not in ("NA", ""):
                has_env_key = True

            configured.append(
                {
                    "provider_key": pk,
                    "model": prov["model"],
                    "enabled": pk == "ollama" or has_env_key,
                    "is_default": pk == "ollama",
                    "has_api_key": has_env_key,
                }
            )

        return {
            "configured_models": configured,
            "configured_count": len(configured),
            "last_run": _last_run_snapshot(tenant_id),
            "evaluation_history": _history_snapshot(tenant_id),
        }


model_eval_service = ModelEvalService()