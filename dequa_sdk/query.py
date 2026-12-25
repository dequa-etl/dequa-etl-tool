"""
Dequa SDK — Query Studio Namespace
"""

from typing import Any, Dict, List, Optional, Union
import pandas as pd


class QueryClient:
    """Client for executing federated pushdown SQL queries."""

    def __init__(self, client: Any):
        self._client = client

    def execute(
        self,
        connection_id: Union[int, str],
        query: str,
        limit: int = 100,
        as_dataframe: bool = True
    ) -> Union[pd.DataFrame, Dict[str, Any]]:
        """
        Executes a SQL query against a registered data source.
        Returns a Pandas DataFrame when as_dataframe=True, else result dict.
        """
        payload = {
            "engine": "direct",
            "connection_id": int(connection_id),
            "sql": query,
            "limit": limit
        }
        res = self._client._request("POST", "query/execute", json=payload)
        if self._client.offline_mode or (isinstance(res, dict) and res.get("offline_fallback")):
            # Provide mock tabular result for offline or fallback mode
            mock_data = [
                {"id": 1, "status": "COMPLETED", "amount": 150.0},
                {"id": 2, "status": "PENDING", "amount": 250.0}
            ]
            if as_dataframe:
                return pd.DataFrame(mock_data)
            return {"columns": ["id", "status", "amount"], "rows": mock_data, "row_count": len(mock_data)}

        # Handle API response
        rows = res.get("rows", res.get("data", []))
        if as_dataframe:
            return pd.DataFrame(rows)
        return res
