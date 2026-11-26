"""
Shared pytest fixtures.

Every test gets a brand-new, empty in-memory SQLite database, so tests never
touch tracker.db and never depend on each other.
"""

import os

# Must be set before the app is imported: app.main runs create_all() against
# the default engine at import time, and we don't want that to create a
# tracker.db file just because the tests ran.
os.environ["DATABASE_URL"] = "sqlite://"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, event  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.database import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402


@pytest.fixture()
def client():
    # StaticPool keeps a single shared connection, so the in-memory database
    # survives across the separate sessions FastAPI opens during one test.
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_connection, _record):
        dbapi_connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(bind=engine)
    TestSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    engine.dispose()


# ---------------------------------------------------------------------------
# Small factories so tests read as "given a recipe..., when I log..."
# ---------------------------------------------------------------------------

@pytest.fixture()
def make_recipe(client):
    def _make(**overrides):
        body = {
            "name": "Chicken Rice Bowl",
            "total_servings": 6,
            "cal_per_serving": 480,
            "protein_per_serving": 42,
            "carbs_per_serving": 55,
            "fat_per_serving": 8,
            "fiber_per_serving": 4,
            **overrides,
        }
        resp = client.post("/recipes/", json=body)
        assert resp.status_code == 201, resp.text
        return resp.json()

    return _make


@pytest.fixture()
def make_profile(client):
    def _make(activate=False, **overrides):
        body = {
            "name": "Cutting",
            "cal_target": 1900,
            "protein_target": 160,
            "carbs_target": 150,
            "fat_target": 55,
            "fiber_target": 30,
            **overrides,
        }
        resp = client.post("/goal-profiles/", json=body)
        assert resp.status_code == 201, resp.text
        profile = resp.json()
        if activate:
            profile = client.patch(f"/goal-profiles/{profile['id']}/activate").json()
        return profile

    return _make


@pytest.fixture()
def manual_entry():
    """Request body for a manual meal log entry (macros are entry totals)."""

    def _body(**overrides):
        return {
            "date": "2026-04-06",
            "time": "08:00:00",
            "meal_type": "breakfast",
            "name": "Overnight Oats",
            "servings": 1,
            "calories": 380,
            "protein": 20,
            "carbs": 52,
            "fat": 9,
            "fiber": 7,
            **overrides,
        }

    return _body
