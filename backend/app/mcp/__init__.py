"""
Dequa ETL - Model Context Protocol (MCP v2) Package
Exposes Dequa's vectorized reconciliation engine, schema drift detection,
and AI root-cause analysis to external AI agents and IDEs.
"""

from app.mcp.server import mcp_server

__all__ = ["mcp_server"]

