"""
Dequa SDK — Native Data Quality & Validation Engine
"""

from dequa_sdk.client import Client
from dequa_sdk.validators import validate, ValidationReport
from dequa_sdk.quarantine import QuarantineRouter
from dequa_sdk.cdc import CdcClient
from dequa_sdk.reverse_etl import ReverseEtlClient
from dequa_sdk.ai import AiClient

__version__ = "1.0.1"
__all__ = ["Client", "validate", "ValidationReport", "QuarantineRouter", "CdcClient", "ReverseEtlClient", "AiClient"]
