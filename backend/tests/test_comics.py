from datetime import datetime, timezone
from types import SimpleNamespace
from uuid import uuid4

import pytest

from app.core.config import settings
from app.db.supabase import db
from app.main import app
from app.core.security import get_current_user
from app.schemas.auth import AuthenticatedUser
from fastapi.testclient import TestClient


OWNER_ID = uuid4()
OTHER_ID = uuid4()
COMIC_ID = uuid4()


def comic_row(owner_id=OWNER_ID, comic_id=COMIC_ID):
    now = datetime.now(timezone.utc).isoformat()
    return {
        "id": str(comic_id),
        "owner_id": str(owner_id),
        "title": "Test Comic",
        "original_story": "A short story",
        "refined_story": None,
        "input_language": "english",
        "dialogue_language": "english",
        "genre": "fantasy",
        "art_style": "western_comic",
        "reading_direction": "ltr",
        "page_count": 3,
        "panels_per_page": [2, 4, 3],
        "visibility": "private",
        "status": "draft",
        "estimated_credits": None,
        "actual_credits": 0,
        "created_at": now,
        "updated_at": now,
        "published_at": None,
    }


@pytest.fixture
def client(monkeypatch):
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id=OWNER_ID, email="owner@example.com", role="authenticated")
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_create_comic_derives_owner_and_defaults_private_draft(client, monkeypatch):
    row = comic_row()
    insert = SimpleNamespace(select=lambda *_: insert, maybe_single=lambda: insert, execute=lambda: SimpleNamespace(data=row))
    table = SimpleNamespace(insert=lambda values: insert)
    monkeypatch.setattr(db, "table", lambda name: table)

    response = client.post("/api/v1/comics", json={"title": "Test Comic", "original_story": "A short story"})

    assert response.status_code == 201
    assert response.json()["owner_id"] == str(OWNER_ID)


def test_create_accepts_actual_wizard_payload(client, monkeypatch):
    row = comic_row()
    insert = SimpleNamespace(select=lambda *_: insert, maybe_single=lambda: insert, execute=lambda: SimpleNamespace(data=row))
    monkeypatch.setattr(db, "table", lambda name: SimpleNamespace(insert=lambda values: insert))
    payload = {
        "title": "Shadows over Taxila", "original_story": "Zain discovers a sealed book in an old haveli.",
        "refined_story": "Zain discovers a sealed book in an old haveli.", "input_language": "english",
        "dialogue_language": "english", "genre": "horror", "art_style": "western_comic",
        "reading_direction": "ltr", "page_count": 3, "panels_per_page": [2, 4, 3],
    }
    response = client.post("/api/v1/comics", json=payload)
    assert response.status_code == 201


def test_missing_required_story_is_reported(client):
    response = client.post("/api/v1/comics", json={"title": "Missing Story"})
    assert response.status_code == 422
    assert any(detail["loc"] == ["body", "original_story"] for detail in response.json()["error"]["details"])


def test_unauthenticated_create_is_rejected(monkeypatch):
    app.dependency_overrides.clear()
    with TestClient(app) as client:
        response = client.post("/api/v1/comics", json={"original_story": "A short story"})
    assert response.status_code == 401


def test_list_is_scoped_paginated_and_filtered(client, monkeypatch):
    class Query:
        def __init__(self):
            self.filters = []
        def select(self, *args, **kwargs): return self
        def eq(self, key, value): self.filters.append((key, value)); return self
        def order(self, *args, **kwargs): return self
        def range(self, *args): self.range_args = args; return self
        def execute(self): return SimpleNamespace(data=[comic_row()], count=1)
    query = Query()
    monkeypatch.setattr(db, "table", lambda name: query)

    response = client.get("/api/v1/comics?page=2&page_size=5&status=draft&visibility=private")

    assert response.status_code == 200
    assert response.json()["page"] == 2
    assert response.json()["page_size"] == 5
    assert query.range_args == (5, 9)
    assert ("owner_id", str(OWNER_ID)) in query.filters
    assert ("status", "draft") in query.filters
    assert ("visibility", "private") in query.filters


@pytest.mark.parametrize("method,path", [("get", f"/api/v1/comics/{COMIC_ID}"), ("patch", f"/api/v1/comics/{COMIC_ID}"), ("delete", f"/api/v1/comics/{COMIC_ID}")])
def test_non_owned_comic_is_not_disclosed(client, monkeypatch, method, path):
    class Query:
        def select(self, *args, **kwargs): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def execute(self): return SimpleNamespace(data=None)
    monkeypatch.setattr(db, "table", lambda name: Query())
    if method == "patch":
        response = client.patch(path, json={"title": "Nope"})
    else:
        response = getattr(client, method)(path)
    assert response.status_code == 404


def test_nonexistent_comic_is_not_disclosed(client, monkeypatch):
    test_non_owned_comic_is_not_disclosed(client, monkeypatch, "get", f"/api/v1/comics/{uuid4()}")


def test_update_validates_combined_page_shape(client, monkeypatch):
    class Query:
        def select(self, *args, **kwargs): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def execute(self): return SimpleNamespace(data=comic_row())
    monkeypatch.setattr(db, "table", lambda name: Query())
    response = client.patch(f"/api/v1/comics/{COMIC_ID}", json={"page_count": 2})
    assert response.status_code == 422


@pytest.mark.parametrize("payload", [
    {"page_count": 0},
    {"page_count": 2, "panels_per_page": [2]},
    {"panels_per_page": [1, 4, 3]},
    {"genre": "not-a-genre"},
    {"owner_id": str(OTHER_ID)},
    {"status": "completed"},
])
def test_invalid_or_protected_fields_are_rejected(client, monkeypatch, payload):
    response = client.post("/api/v1/comics", json={"original_story": "A story", **payload})
    assert response.status_code == 422


def test_validation_response_identifies_invalid_comic_field(client):
    response = client.post("/api/v1/comics", json={"original_story": "A story", "art_style": "Western comic"})

    assert response.status_code == 422
    body = response.json()["error"]
    assert body["code"] == "validation_error"
    assert any(detail["loc"] == ["body", "art_style"] for detail in body["details"])
    assert all("input" not in detail for detail in body["details"])


def test_update_owned_comic(client, monkeypatch):
    row = comic_row()
    class Query:
        def __init__(self): self.update_values = None
        def select(self, *args, **kwargs): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def update(self, values): self.update_values = values; return self
        def execute(self): return SimpleNamespace(data=row)
    query = Query()
    monkeypatch.setattr(db, "table", lambda name: query)
    response = client.patch(f"/api/v1/comics/{COMIC_ID}", json={"title": "Updated"})
    assert response.status_code == 200
    assert query.update_values["title"] == "Updated"


def test_delete_owned_comic(client, monkeypatch):
    class Query:
        def select(self, *args, **kwargs): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def delete(self): return self
        def execute(self): return SimpleNamespace(data=comic_row())
    monkeypatch.setattr(db, "table", lambda name: Query())
    response = client.delete(f"/api/v1/comics/{COMIC_ID}")
    assert response.status_code == 204


def test_database_errors_are_sanitized(client, monkeypatch):
    monkeypatch.setattr(db, "table", lambda name: (_ for _ in ()).throw(RuntimeError("connection string secret")))
    response = client.get("/api/v1/comics")
    assert response.status_code == 500
    assert "connection string" not in response.text


def test_duplicate_uses_authorized_atomic_rpc_and_returns_new_comic(client, monkeypatch):
    source = comic_row()
    duplicate_id = uuid4()
    duplicated = {**source, "id": str(duplicate_id), "title": "Test Comic (Copy)", "visibility": "private", "status": "draft"}
    calls = {}

    class Query:
        def select(self, *args, **kwargs): return self
        def eq(self, key, value): calls.setdefault("filters", []).append((key, value)); return self
        def maybe_single(self): return self
        def execute(self): return SimpleNamespace(data=source if calls.get("lookup") != "duplicate" else duplicated)

    class Rpc:
        def execute(self): calls["rpc"] = True; return SimpleNamespace(data=str(duplicate_id))

    def table(name):
        query = Query()
        if name == "comics":
            original_execute = query.execute
            def execute():
                calls["lookup"] = "duplicate" if calls.get("rpc") else "source"
                return original_execute()
            query.execute = execute
        return query

    monkeypatch.setattr(db, "table", table)
    monkeypatch.setattr(db, "rpc", lambda name, params: (calls.update({"rpc_name": name, "rpc_params": params}) or Rpc()))
    response = client.post(f"/api/v1/comics/{COMIC_ID}/duplicate")

    assert response.status_code == 201
    assert response.json()["id"] == str(duplicate_id)
    assert calls["rpc_name"] == "duplicate_comic"
    assert calls["rpc_params"] == {"p_source_comic_id": str(COMIC_ID), "p_owner_id": str(OWNER_ID)}
    assert response.json()["visibility"] == "private"
    assert response.json()["status"] == "draft"


def test_duplicate_does_not_disclose_unowned_source(client, monkeypatch):
    class Query:
        def select(self, *args, **kwargs): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def execute(self): return SimpleNamespace(data=None)
    monkeypatch.setattr(db, "table", lambda name: Query())
    response = client.post(f"/api/v1/comics/{COMIC_ID}/duplicate")
    assert response.status_code == 404
