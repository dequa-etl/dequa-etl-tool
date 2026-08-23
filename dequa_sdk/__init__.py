"""
Dequa SDK — Native Data Quality & Validation Engine
"""

from dequa_sdk.client import Client
from dequa_sdk.validators import validate, ValidationReport
from dequa_sdk.quarantine import QuarantineRouter

__version__ = "1.0.1"
__all__ = ["Client", "validate", "ValidationReport", "QuarantineRouter"]
