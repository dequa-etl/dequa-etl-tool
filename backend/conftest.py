import os
import sys

import pytest

# Ensure the backend app package is importable
sys.path.insert(0, os.path.dirname(__file__))


@pytest.fixture(scope="session")
def anyio_backend():
    return "asyncio"
