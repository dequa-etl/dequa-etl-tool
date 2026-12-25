"""
Dequa MCP v2 CLI Runner
Entry point for running the Dequa MCP server via stdio (for Claude Desktop / Cursor)
or via HTTP / SSE.

Usage:
  python -m app.mcp.cli                      # Runs stdio mode (default)
  python -m app.mcp.cli --transport sse      # Runs SSE server
"""

import sys
import argparse
from app.mcp.server import mcp_server


def main():
    parser = argparse.ArgumentParser(description="Dequa ETL MCP v2 Server")
    parser.add_argument(
        "--transport",
        choices=["stdio", "sse", "streamable-http"],
        default="stdio",
        help="Transport protocol (stdio for IDEs like Cursor/Claude Desktop, sse for HTTP)"
    )
    parser.add_argument(
        "--port",
        type=int,
        default=8001,
        help="Port for SSE / streamable-http transport (default: 8001)"
    )
    parser.add_argument(
        "--host",
        type=str,
        default="127.0.0.1",
        help="Host for SSE / streamable-http transport (default: 127.0.0.1)"
    )

    args = parser.parse_args()

    if args.transport == "stdio":
        # Run standard I/O for Claude Desktop, Cursor, VS Code
        mcp_server.run(transport="stdio")
    else:
        # Run SSE or streamable-http
        mcp_server.run(transport=args.transport, host=args.host, port=args.port)


if __name__ == "__main__":
    main()

