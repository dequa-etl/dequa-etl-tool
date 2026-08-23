"""
GitOps Commit & PR Correlator

Correlates pipeline failure timestamps with recent Git commits, dbt PR merges,
and database DDL schema drift events.
"""

from typing import Any, Dict, List, Optional
from datetime import datetime, timedelta


class GitOpsCorrelator:
    """Correlates system failure timestamps with code deployment events."""

    def find_correlated_commits(
        self,
        failure_timestamp_iso: str,
        recent_commits: List[Dict[str, Any]],
        window_minutes: int = 60
    ) -> List[Dict[str, Any]]:
        """
        Finds commits pushed within `window_minutes` prior to the failure timestamp.
        """
        correlated = []
        try:
            fail_dt = datetime.fromisoformat(failure_timestamp_iso.replace("Z", "+00:00"))
        except Exception:
            fail_dt = datetime.utcnow()

        window_start = fail_dt - timedelta(minutes=window_minutes)

        for commit in recent_commits:
            commit_time_str = commit.get("timestamp", commit.get("date", ""))
            try:
                commit_dt = datetime.fromisoformat(commit_time_str.replace("Z", "+00:00"))
                if window_start <= commit_dt <= fail_dt + timedelta(minutes=5):
                    correlated.append({
                        "commit_hash": commit.get("hash", commit.get("id", "unknown")),
                        "author": commit.get("author", "unknown"),
                        "message": commit.get("message", ""),
                        "minutes_before_failure": round((fail_dt - commit_dt).total_seconds() / 60.0, 1),
                        "likelihood": "HIGH" if (fail_dt - commit_dt).total_seconds() < 1800 else "MEDIUM"
                    })
            except Exception:
                continue

        return correlated


gitops_correlator = GitOpsCorrelator()
