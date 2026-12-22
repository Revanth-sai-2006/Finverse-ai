import os
import sys
import tempfile
from pathlib import Path

# isolated SQLite DB + no Redis + no LLM for tests (must be set before app import)
_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["REDIS_URL"] = ""
os.environ["OPENAI_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""
os.environ.setdefault("FORECAST_USE_LSTM", "false")  # keep tests fast; LSTM covered by test_forecast_lstm
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def demo_headers(client):
    r = client.post("/api/v1/auth/demo")
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="session")
def demo_df():
    from app.ml.features import transactions_to_df
    from app.services.seed import generate_transactions

    return transactions_to_df([{**t, "id": i} for i, t in enumerate(generate_transactions(months=24, seed=2027))])
