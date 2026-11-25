import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.db.supabase import db
from app.main import app


def make_settings(**overrides):
    values = {
        "SUPABASE_URL": "https://project.supabase.co",
        "SUPABASE_SERVICE_ROLE_KEY": "service-role-test-value",
        "APP_ENV": "development",
        "CORS_ORIGINS": "http://localhost:3000",
    }
    values.update(overrides)
    return Settings(_env_file=None, **values)


def test_vite_development_origin_is_allowed(monkeypatch):
    monkeypatch.setattr(db, "health_check", lambda: None)
    response = TestClient(app).options(
        "/health",
        headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET"},
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_loopback_vite_origin_is_allowed(monkeypatch):
    monkeypatch.setattr(db, "health_check", lambda: None)
    response = TestClient(app).options(
        "/health",
        headers={"Origin": "http://127.0.0.1:3000", "Access-Control-Request-Method": "GET"},
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:3000"


def test_production_requires_https_origins():
    settings = make_settings(APP_ENV="production", CORS_ORIGINS="https://comic.example")

    assert settings.cors_origin_list == ["https://comic.example"]


@pytest.mark.parametrize(
    "overrides",
    [
        {"SUPABASE_SERVICE_ROLE_KEY": ""},
        {"APP_ENV": "production", "CORS_ORIGINS": "http://comic.example"},
        {"CORS_ORIGINS": "*"},
        {"unexpected_setting": "value"},
    ],
)
def test_invalid_environment_configuration_is_rejected(overrides):
    with pytest.raises(ValueError):
        make_settings(**overrides)


def test_service_role_key_never_appears_in_api_responses(monkeypatch):
    secret = "service-role-test-value"
    monkeypatch.setattr(db, "health_check", lambda: None)
    responses = [TestClient(app).get("/"), TestClient(app).get("/health")]

    assert all(secret not in response.text for response in responses)
