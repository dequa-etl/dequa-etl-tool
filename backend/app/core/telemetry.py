import time
import logging
from contextlib import contextmanager

logger = logging.getLogger("aegis.telemetry")

try:
    from opentelemetry import trace
    OTEL_AVAILABLE = True
except ImportError:
    OTEL_AVAILABLE = False

if OTEL_AVAILABLE:
    tracer = trace.get_tracer("aegis-etl")
else:
    class MockSpan:
        def __init__(self, name):
            self.name = name
            self.start_time = None
            self.end_time = None

        def __enter__(self):
            self.start_time = time.time()
            logger.info(f"[Telemetry] Span started: {self.name}")
            return self

        def __exit__(self, exc_type, exc_val, exc_tb):
            self.end_time = time.time()
            duration = (self.end_time - self.start_time) * 1000
            status = "ERROR" if exc_type else "OK"
            logger.info(f"[Telemetry] Span ended: {self.name} | Duration: {duration:.2f}ms | Status: {status}")
            if exc_val:
                logger.error(f"[Telemetry] Span {self.name} exception: {exc_val}")
            return False

        def set_attribute(self, key, value):
            logger.debug(f"[Telemetry] Span {self.name} attribute: {key}={value}")

    class MockTracer:
        def start_as_current_span(self, name):
            return MockSpan(name)

    tracer = MockTracer()

@contextmanager
def trace_span(name: str, attributes: dict = None):
    """
    Context manager to trace code execution using OpenTelemetry.
    Falls back to a structured logger in development/sandbox mode.
    """
    with tracer.start_as_current_span(name) as span:
        if attributes:
            for k, v in attributes.items():
                if hasattr(span, "set_attribute"):
                    span.set_attribute(k, v)
        yield span

def trace_decorator(name: str):
    """
    Decorator to trace a function using OpenTelemetry.
    """
    def decorator(func):
        def wrapper(*args, **kwargs):
            attrs = {}
            if len(args) > 0:
                attrs["arg_0"] = str(args[0])
            with trace_span(name, attrs):
                return func(*args, **kwargs)
        return wrapper
    return decorator
