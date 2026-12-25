import os
import sys

import pytest

# Ensure the backend app package is importable
sys.path.insert(0, os.path.dirname(__file__))
# Ensure repo-root packages (e.g. dequa_sdk) are importable
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# ---- Test DB isolation ---------------------------------------------------
# Run the suite against a throwaway SQLite database so tests never mutate the
# shared development database (backend/etl_saas.db). This also keeps rowid /
# tenant-id churn from accumulating across runs, which previously caused
# cross-test tenant-id collisions and flaky NOT NULL failures.
# The filename includes the PID so parallel pytest runs on the same checkout
# cannot collide on a shared .db file.
# NOTE: this must run at import time (conftest is imported before any test
# module), because several test modules read app settings / build the engine
# at import time.
_TEST_DB = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), f".pytest_test_{os.getpid()}.db"
)
if os.path.exists(_TEST_DB):
    try:
        os.remove(_TEST_DB)
    except OSError:
        pass
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB}"


def pytest_sessionfinish(session, exitstatus):
    """Remove the throwaway test database once the whole session is done."""
    try:
        if os.path.exists(_TEST_DB):
            os.remove(_TEST_DB)
    except OSError:
        pass


@pytest.fixture(scope="session")
def anyio_backend():
    return "asyncio"