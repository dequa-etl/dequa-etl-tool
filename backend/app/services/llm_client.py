import logging
import json
import re
import requests
import time
from typing import Optional, Tuple, Dict, Any
from sqlalchemy.orm import Session
from app.database import models
from app.core.config import settings
from app.services.model_eval_service import validate_custom_url

logger = logging.getLogger(__name__)


# Matches API keys / tokens / secrets carried in URL query strings so they can
# be stripped before an error message reaches a log, an API response, or a UI
# toast. Applied defensively to every exception string that may embed a request
# URL (requests/urllib3 exceptions include the full URL).
_SENSITIVE_PARAM_RE = re.compile(
    r"([?&](?:key|api_key|apikey|token|access_token|password|secret|signature|sig)=)[^&\s'\"]+",
    re.IGNORECASE,
)


def redact_sensitive_text(text: Any) -> str:
    """Redact credential-bearing query parameters from arbitrary error text."""
    if not text:
        return "" if text is None else str(text)
    return _SENSITIVE_PARAM_RE.sub(r"\1[REDACTED]", str(text))

DEFAULT_MODELS = {
    "gemini": "gemini-2.5-flash",
    "openai": "gpt-4o",
    "anthropic": "claude-opus-4-8",
    "groq": "llama3-70b-8192",
    "mistral": "mistral-large-latest",
    "deepseek": "deepseek-chat",
    "xai": "grok-3",
    "ollama": "mistral",
    "custom": "",
}


def resolve_tenant_llm_config(
    db: Session,
    tenant_id: int,
    requested_provider: Optional[str] = None
) -> Tuple[str, Optional[str], Optional[str], Optional[str]]:
    """
    Resolves the LLM provider, API key, model name, and custom URL for a given tenant.
    Resolution priority:
    1. Explicit requested_provider (if provided and != 'default')
    2. Configured tenant default in database (is_default == True and enabled == True)
    3. First enabled provider with an API key
    4. System default from settings.LLM_PROVIDER
    """
    key = (requested_provider or "").lower().strip()
    if key and key not in ("default", "none"):
        cfg = db.query(models.LLMProviderConfig).filter(
            models.LLMProviderConfig.tenant_id == tenant_id,
            models.LLMProviderConfig.provider_key == key
        ).first()
        if cfg and cfg.enabled:
            return (
                cfg.provider_key,
                cfg.api_key or None,
                cfg.model or DEFAULT_MODELS.get(cfg.provider_key, ""),
                cfg.custom_url or None
            )

    # 2. Configured tenant default that is enabled
    default_cfg = db.query(models.LLMProviderConfig).filter(
        models.LLMProviderConfig.tenant_id == tenant_id,
        models.LLMProviderConfig.is_default == True,
        models.LLMProviderConfig.enabled == True
    ).first()

    if default_cfg:
        return (
            default_cfg.provider_key,
            default_cfg.api_key or None,
            default_cfg.model or DEFAULT_MODELS.get(default_cfg.provider_key, ""),
            default_cfg.custom_url or None
        )

    # 3. Any enabled provider (e.g. gemini configured by user)
    enabled_cfg = db.query(models.LLMProviderConfig).filter(
        models.LLMProviderConfig.tenant_id == tenant_id,
        models.LLMProviderConfig.enabled == True
    ).first()

    if enabled_cfg:
        return (
            enabled_cfg.provider_key,
            enabled_cfg.api_key or None,
            enabled_cfg.model or DEFAULT_MODELS.get(enabled_cfg.provider_key, ""),
            enabled_cfg.custom_url or None
        )

    # 4. System default fallback
    sys_prov = (settings.LLM_PROVIDER or "ollama").lower()
    return (sys_prov, None, DEFAULT_MODELS.get(sys_prov, ""), None)


def call_llm(
    provider_key: str,
    prompt: str,
    api_key: Optional[str] = None,
    model_name: Optional[str] = None,
    custom_url: Optional[str] = None,
    system_prompt: Optional[str] = None,
    timeout: float = 35.0
) -> str:
    """
    Direct zero-dependency HTTP client supporting all major LLM providers.
    Uses Google Generative Language REST API for Gemini, Anthropic Messages API for Claude,
    and standard OpenAI-compatible completions for OpenAI, Groq, Mistral, DeepSeek, xAI, Ollama, and Custom.
    """
    pk = (provider_key or "ollama").lower().strip()
    model = model_name or DEFAULT_MODELS.get(pk, "")

    if pk == "gemini":
        if not api_key:
            raise ValueError("Google Gemini API key is not configured. Please enter your API key in Settings -> AI Providers.")
        clean_model = model.replace("gemini/", "") if model else "gemini-2.5-flash"
        # API key is sent via the x-goog-api-key header so it never appears in
        # the URL (URLs leak into logs, error messages, and exception text).
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{clean_model}:generateContent"
        headers = {"x-goog-api-key": api_key}

        contents = []
        if system_prompt:
            contents.append({"role": "user", "parts": [{"text": f"System Instructions:\n{system_prompt}"}]})
            contents.append({"role": "model", "parts": [{"text": "Understood. I will follow these instructions."}]})
        contents.append({"role": "user", "parts": [{"text": prompt}]})

        body = {
            "contents": contents,
            "generationConfig": {
                "temperature": 0.2,
                "maxOutputTokens": 2048,
            }
        }
        max_attempts = 3
        last_error = None
        for attempt in range(1, max_attempts + 1):
            try:
                res = requests.post(url, headers=headers, json=body, timeout=timeout, allow_redirects=False)
                if not res.ok:
                    try:
                        err_data = res.json()
                        err_msg = err_data.get("error", {}).get("message", res.text)
                    except Exception:
                        err_msg = res.text
                    last_error = RuntimeError(f"Gemini API error ({res.status_code}): {err_msg}")
                    if res.status_code in (429, 500, 502, 503, 504) and attempt < max_attempts:
                        # Extract suggested retry time if provided by Google (e.g. "Please retry in 5.2s")
                        retry_match = re.search(r"Please retry in ([0-9.]+)s", err_msg)
                        if retry_match:
                            retry_s = float(retry_match.group(1)) + 0.5
                            if retry_s > 6.0:
                                # Free-tier quota exceeded for the full minute; fail fast to allow graceful fallback
                                raise last_error
                            logger.info("Gemini quota backoff: waiting %.1fs before attempt %d", retry_s, attempt + 1)
                            time.sleep(retry_s)
                        else:
                            time.sleep(2.0 * attempt)
                        continue
                    raise last_error

                data = res.json()
                candidates = data.get("candidates", [])
                if not candidates:
                    raise RuntimeError("Gemini returned an empty candidate list.")
                parts = candidates[0].get("content", {}).get("parts", [])
                if not parts:
                    raise RuntimeError("Gemini returned content with no text parts.")
                return parts[0].get("text", "")
            except requests.RequestException as req_err:
                last_error = RuntimeError(f"Gemini connection error: {redact_sensitive_text(req_err)}")
                if attempt < max_attempts:
                    time.sleep(1.5 * attempt)
                    continue
                raise last_error
        if last_error:
            raise last_error

    elif pk == "anthropic":
        if not api_key:
            raise ValueError("Anthropic Claude API key is not configured. Please enter your API key in Settings -> AI Providers.")
        clean_model = model.replace("anthropic/", "") if model else "claude-3-5-sonnet-20241022"
        url = "https://api.anthropic.com/v1/messages"
        headers = {
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json"
        }
        body: Dict[str, Any] = {
            "model": clean_model,
            "max_tokens": 2048,
            "messages": [{"role": "user", "content": prompt}]
        }
        if system_prompt:
            body["system"] = system_prompt

        res = requests.post(url, headers=headers, json=body, timeout=timeout, allow_redirects=False)
        if not res.ok:
            try:
                err_data = res.json()
                err_msg = err_data.get("error", {}).get("message", res.text)
            except Exception:
                err_msg = res.text
            raise RuntimeError(f"Anthropic API error ({res.status_code}): {err_msg}")

        data = res.json()
        content = data.get("content", [])
        if content and isinstance(content, list):
            return content[0].get("text", "")
        return ""

    else:
        # OpenAI-compatible providers: openai, groq, mistral, deepseek, xai, custom, ollama
        if pk in ("ollama", "custom") and custom_url:
            # Re-validate at connect time (DNS re-resolution) so a URL that was
            # safe when persisted / tested cannot be rebound to an internal
            # address later. Rejects loopback/private/link-local/metadata hosts.
            custom_url = validate_custom_url(custom_url)
        endpoint_map = {
            "openai": "https://api.openai.com/v1/chat/completions",
            "groq": "https://api.groq.com/openai/v1/chat/completions",
            "mistral": "https://api.mistral.ai/v1/chat/completions",
            "deepseek": "https://api.deepseek.com/chat/completions",
            "xai": "https://api.x.ai/v1/chat/completions",
            "ollama": f"{(custom_url or 'http://localhost:11434').rstrip('/')}/v1/chat/completions",
            "custom": f"{(custom_url or 'http://localhost:8000/v1').rstrip('/')}/chat/completions"
        }
        url = endpoint_map.get(pk, "https://api.openai.com/v1/chat/completions")
        headers = {"Content-Type": "application/json"}
        if api_key and api_key != "••••••••":
            headers["Authorization"] = f"Bearer {api_key}"

        clean_model = model.replace("openai/", "") if model else DEFAULT_MODELS.get(pk, "gpt-4o")
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        body = {
            "model": clean_model,
            "messages": messages,
            "temperature": 0.2,
            "max_tokens": 2048
        }
        res = requests.post(url, headers=headers, json=body, timeout=timeout, allow_redirects=False)
        if not res.ok:
            try:
                err_data = res.json()
                err_msg = err_data.get("error", {}).get("message", res.text)
            except Exception:
                err_msg = res.text
            raise RuntimeError(f"{pk.capitalize()} API error ({res.status_code}): {err_msg}")

        data = res.json()
        choices = data.get("choices", [])
        if not choices:
            raise RuntimeError(f"{pk.capitalize()} returned an empty response.")
        return choices[0].get("message", {}).get("content", "")


def test_provider_connection(
    provider_key: str,
    api_key: Optional[str] = None,
    model_name: Optional[str] = None,
    custom_url: Optional[str] = None
) -> Tuple[bool, str]:
    """
    Sends a test request to verify API connectivity and credentials for the specified provider.
    Returns (True, message) on success, or (False, error_message) on failure.
    """
    try:
        ans = call_llm(
            provider_key=provider_key,
            prompt="Reply with exactly: ok",
            api_key=api_key,
            model_name=model_name,
            custom_url=custom_url,
            timeout=15.0
        )
        if "ok" in ans.lower():
            return True, f"{provider_key.capitalize()} connection verified successfully."
        return True, f"{provider_key.capitalize()} connected (response: {ans[:60].strip()})."
    except Exception as e:
        safe_err = redact_sensitive_text(e)
        logger.warning(f"Connection test failed for provider '{provider_key}': {safe_err}")
        return False, safe_err
