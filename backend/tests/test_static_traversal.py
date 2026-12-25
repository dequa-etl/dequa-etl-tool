"""Regression tests for the SPA catch-all static file handler.

Covers CWE-22 path traversal via percent-encoded ``..`` segments aimed at
``/etc/passwd``, ``/app/backend/.env``, the repo-root ``.env``, etc. When the
frontend ``dist`` directory is absent the catch-all route is never registered,
so those requests 404 by default — the assertions must hold in both setups.
"""

import os

import pytest
from fastapi.testclient import TestClient

from app.main import _DIST_DIR, app

TRAVERSAL_PATHS = [
    "/..%2fetc/passwd",                                   # ..%2f style
    "/..%2f..%2f..%2fetc%2fpasswd",                       # nested + encoded slashes
    "/..%2f..%2f..%2f..%2f..%2fetc/passwd",               # multi-level escaping
    "/%2e%2e/%2e%2e/%2e%2e/%2e%2e/etc/passwd",            # %2e%2e segments
    "/%2e%2e%2f%2e%2e%2fetc%2fpasswd",                    # fully encoded
    "/..%5c..%5c..%5cetc%5cpasswd",                       # ..%5c (backslash) style
    "/..%252f..%252f..%252fetc/passwd",                   # double-encoded
    "/..%2f..%2f..%2fapp%2fbackend%2f.env",               # backend .env
    "/..%2f..%2f..%2f.env",                               # repo-root .env
    "/..%2f..%2f..%2f..%2fetc%2fhostname",
]


def _has_dist() -> bool:
    return os.path.isdir(_DIST_DIR)


@pytest.mark.parametrize("path", TRAVERSAL_PATHS)
def test_traversal_requests_never_serve_file_contents(path):
    client = TestClient(app)
    resp = client.get(path)
    # 404 is the required outcome; a 200 is only acceptable when the catch-all
    # is not registered at all (no dist build) and FastAPI 404s anyway.
    assert resp.status_code == 404 or (
        not _has_dist() and resp.status_code == 200
    ), f"{path} -> {resp.status_code} (dist={_has_dist()})"
    # If a target file had been leaked, its contents would appear here.
    assert "root:" not in resp.text
    assert "DATABASE_URL" not in resp.text
    assert "SQLite format" not in resp.text


def test_root_still_serves_spa_or_404():
    """The catch-all must keep working for the SPA root, or 404 if no dist."""
    client = TestClient(app)
    resp = client.get("/")
    assert resp.status_code in (200, 404)


def test_real_asset_still_served():
    """A genuine file inside dist (index.html) must still be served."""
    if not _has_dist():
        pytest.skip("frontend/dist is not built in this checkout")
    index = os.path.join(_DIST_DIR, "index.html")
    if not os.path.isfile(index):
        pytest.skip("index.html missing from frontend/dist")
    client = TestClient(app)
    resp = client.get("/index.html")
    assert resp.status_code == 200
    assert resp.headers.get("content-type", "").startswith("text/html")
    assert "root:" not in resp.text