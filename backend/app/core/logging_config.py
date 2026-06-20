import logging
import json
import contextvars
from datetime import datetime

# ContextVar to propagate unique X-Request-ID values across async/sync thread contexts safely
request_id_var = contextvars.ContextVar("request_id", default="-")

class StructuredJSONFormatter(logging.Formatter):
    """
    Custom logging Formatter that parses LogRecord details and serializes them
    as a high-fidelity, single-line JSON log entry for automated tracing.
    """
    def format(self, record: logging.LogRecord) -> str:
        log_data = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "level": record.levelname,
            "message": record.getMessage(),
            "logger": record.name,
            "module": record.module,
            "function": record.funcName,
            "line": record.lineno,
            "request_id": request_id_var.get()
        }
        
        # Append traceback if an exception is captured in the record
        if record.exc_info:
            log_data["exception"] = self.formatException(record.exc_info)
            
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
