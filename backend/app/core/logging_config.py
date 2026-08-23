import logging
import json
import contextvars
from datetime import datetime

# ContextVar to propagate unique X-Request-ID values across async/sync thread contexts safely
request_id_var = contextvars.ContextVar("request_id", default="-")

import re

_PII_PATTERNS = [
    # Match API keys (OpenAI sk- keys, Google AIzaSy keys)
    (r'\b(sk-[a-zA-Z0-9]{32,})\b', '[REDACTED_API_KEY]'),
    (r'\b(AIzaSy[a-zA-Z0-9_-]{33})\b', '[REDACTED_API_KEY]'),
    # Match credentials in keys/passwords fields
    (r'(?i)\b(password|pass|secret|api_key|token|license_key)\b\s*[:=]\s*["\']([^"\']+)["\']', r'\1="[REDACTED]"'),
    (r'(?i)\b(password|pass|secret|api_key|token|license_key)\b\s*[:=]\s*([^\s,;]+)', r'\1=[REDACTED]'),
]

def sanitize_message(message: str) -> str:
    if not isinstance(message, str):
        return message
    sanitized = message
    for pattern, repl in _PII_PATTERNS:
        sanitized = re.sub(pattern, repl, sanitized)
    return sanitized

class StructuredJSONFormatter(logging.Formatter):
    """
    Custom logging Formatter that parses LogRecord details and serializes them
    as a high-fidelity, single-line JSON log entry for automated tracing,
    while automatically sanitizing credentials and sensitive tokens.
    """
    def format(self, record: logging.LogRecord) -> str:
        msg = record.getMessage()
        log_data = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "level": record.levelname,
            "message": sanitize_message(msg),
            "logger": record.name,
            "module": record.module,
            "function": record.funcName,
            "line": record.lineno,
            "request_id": request_id_var.get()
        }
        
        # Append traceback if an exception is captured in the record
        if record.exc_info:
            log_data["exception"] = sanitize_message(self.formatException(record.exc_info))
            
        return json.dumps(log_data)

def setup_logging():
    """
    Overhauls standard logging and Uvicorn log configurations to redirect all 
    application and server logs through our StructuredJSONFormatter console stream.
    """
    root_logger = logging.getLogger()
    
    # Remove existing pre-configured standard text handlers
    for handler in root_logger.handlers[:]:
        root_logger.removeHandler(handler)
        
    # Bind console handler utilizing JSON Formatter
    console_handler = logging.StreamHandler()
    console_handler.setFormatter(StructuredJSONFormatter())
    
    root_logger.setLevel(logging.INFO)
    root_logger.addHandler(console_handler)
    
    # Force propagation on webserver loggers to bubble through our JSON formatter handler
    for logger_name in ["uvicorn", "uvicorn.error", "uvicorn.access", "fastapi"]:
        l = logging.getLogger(logger_name)
        l.handlers = []
        l.propagate = True
