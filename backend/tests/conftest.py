import os
from contextlib import asynccontextmanager
from tempfile import TemporaryDirectory
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient


def pytest_configure(config):
    # Isolate accounts, test uploads and pytest temp files from the live reader.
    workspace = TemporaryDirectory(prefix=".pytest-run-", dir=config.rootpath)
    config.add_cleanup(workspace.cleanup)
    if config.option.basetemp is None:
        config.option.basetemp = f"{workspace.name}/tmp"
    os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{workspace.name}/tests.db"
    os.environ["LOCAL_STORAGE_DIR"] = f"{workspace.name}/storage"
    os.environ["ENVIRONMENT"] = "development"


@pytest.fixture(autouse=True)
async def setup_database():
    from app.database.session import engine, init_db
    await init_db()
    yield
    await engine.dispose()


@asynccontextmanager
async def signed_in_client():
    from app.main import app
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        result = await client.post("/api/auth/register", json={
            "email": f"{uuid4()}@example.com", "password": "test-only-password",
        })
        assert result.status_code == 201, result.text
        yield client
