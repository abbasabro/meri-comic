from fastapi.testclient import TestClient

from app.db.supabase import db
from app.main import app


def test_health_endpoint_reports_connected_database(monkeypatch):
    monkeypatch.setattr(db, "health_check", lambda: None)
    response = TestClient(app).get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "healthy", "database": "connected"}


def test_health_endpoint_does_not_expose_internal_errors(monkeypatch):
    def fail():
        raise RuntimeError("secret details")

    monkeypatch.setattr(db, "health_check", fail)
    response = TestClient(app).get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "unhealthy", "database": "disconnected"}
    assert "secret details" not in response.text
