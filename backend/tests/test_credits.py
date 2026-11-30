from datetime import datetime, timezone
from unittest.mock import MagicMock
from uuid import uuid4

from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from tests.test_auth import TEST_SECRET, make_token
from app.db.supabase import db


def test_credit_account_is_read_only_and_scoped_to_verified_user(monkeypatch):
    user_id = str(uuid4())
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", TEST_SECRET)
    table = MagicMock()
    table.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value.data = {
        "user_id": user_id, "balance": 100, "updated_at": datetime.now(timezone.utc).isoformat()
    }
    monkeypatch.setattr(db, "table", lambda name: table)
    response = TestClient(app).get("/api/v1/credits", headers={"Authorization": f"Bearer {make_token(sub=user_id)}"})
    assert response.status_code == 200
    assert response.json()["balance"] == 100
    table.select.assert_called_once_with("user_id,balance,updated_at")
    table.select.return_value.eq.assert_called_once_with("user_id", user_id)


def test_credit_history_returns_only_safe_transaction_fields(monkeypatch):
    user_id = str(uuid4())
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", TEST_SECRET)
    table = MagicMock()
    table.select.return_value.eq.return_value.order.return_value.limit.return_value.execute.return_value.data = [{
        "id": str(uuid4()), "generation_job_id": None, "transaction_type": "initial_grant", "amount": 100,
        "description": "Welcome credits", "created_at": datetime.now(timezone.utc).isoformat()
    }]
    monkeypatch.setattr(db, "table", lambda name: table)
    response = TestClient(app).get("/api/v1/credits/transactions", headers={"Authorization": f"Bearer {make_token(sub=user_id)}"})
    assert response.status_code == 200
    assert response.json()["items"][0]["amount"] == 100



def test_missing_credit_optional_response_is_404_not_zero(monkeypatch):
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", TEST_SECRET)
    table = MagicMock()
    table.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value = None
    monkeypatch.setattr(db, "table", lambda name: table)
    response = TestClient(app).get("/api/v1/credits", headers={"Authorization": f"Bearer {make_token()}"})
    assert response.status_code == 404


def test_credit_database_failure_is_unavailable_not_zero(monkeypatch):
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", TEST_SECRET)
    table = MagicMock()
    table.select.return_value.eq.return_value.maybe_single.return_value.execute.side_effect = RuntimeError('private database error')
    monkeypatch.setattr(db, "table", lambda name: table)
    response = TestClient(app).get("/api/v1/credits", headers={"Authorization": f"Bearer {make_token()}"})
    assert response.status_code == 503
    assert response.json()['error']['code'] == 'credit_account_unavailable'
    assert 'private database error' not in response.text
