from datetime import datetime, timezone
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.security import get_current_user
from app.main import app
from app.schemas.auth import AuthenticatedUser
from app.db.supabase import db

OWNER = uuid4()
OTHER = uuid4()
COMIC = uuid4()
PAGE = uuid4()
PANEL = uuid4()
CHARACTER = uuid4()


def now(): return datetime.now(timezone.utc).isoformat()


def character_row(comic_id=COMIC, character_id=CHARACTER):
    return {"id": str(character_id), "comic_id": str(comic_id), "name": "Asha", "role": "protagonist", "appearance": "Tall", "hair": "Black", "eyes": "Brown", "clothing": "Coat", "distinctive_features": None, "personality": "Brave", "abilities": None, "created_at": now(), "updated_at": now()}


def page_row(comic_id=COMIC):
    return {"id": str(PAGE), "comic_id": str(comic_id), "page_number": 1, "created_at": now(), "updated_at": now()}


def panel_row(page_id=PAGE):
    return {"id": str(PANEL), "page_id": str(page_id), "panel_number": 1, "scene_description": "Opening scene", "image_asset_id": None, "generation_status": "pending", "layout_config": {}, "created_at": now(), "updated_at": now()}


@pytest.fixture
def client():
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id=OWNER, email="owner@example.com", role="authenticated")
    with TestClient(app) as test_client: yield test_client
    app.dependency_overrides.clear()


def test_content_requires_authentication():
    app.dependency_overrides.clear()
    with TestClient(app) as client:
        assert client.get(f"/api/v1/comics/{COMIC}/characters").status_code == 401


def test_character_create_and_list_are_owner_scoped(client, monkeypatch):
    class Query:
        def __init__(self, data): self.data = data
        def select(self, *args, **kwargs): return self
        def eq(self, *args): return self
        def order(self, *args): return self
        def insert(self, values): self.insert_values = values; return self
        def maybe_single(self): return self
        def execute(self): return SimpleNamespace(data=self.data)
    comic_query = Query({"id": str(COMIC)})
    char_query = Query([character_row()])
    monkeypatch.setattr(db, "table", lambda name: comic_query if name == "comics" else char_query)

    created = client.post(f"/api/v1/comics/{COMIC}/characters", json={"name": "Asha", "role": "protagonist"})
    listed = client.get(f"/api/v1/comics/{COMIC}/characters")

    assert created.status_code == 201
    assert listed.status_code == 200
    assert char_query.insert_values["comic_id"] == str(COMIC)


def test_character_invalid_role_is_rejected(client):
    response = client.post(f"/api/v1/comics/{COMIC}/characters", json={"name": "Asha", "role": "wizard"})
    assert response.status_code == 422


def test_page_and_panel_creation_enforces_parent_ownership(client, monkeypatch):
    class Query:
        def __init__(self, data): self.data = data
        def select(self, *args, **kwargs): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def insert(self, values): self.values = values; return self
        def execute(self): return SimpleNamespace(data=self.data)
    comic_query = Query({"id": str(COMIC)})
    page_query = Query(page_row())
    panel_query = Query(panel_row())
    def table(name): return {"comics": comic_query, "comic_pages": page_query, "comic_panels": panel_query}[name]
    monkeypatch.setattr(db, "table", table)

    page_response = client.post(f"/api/v1/comics/{COMIC}/pages", json={"page_number": 1})
    panel_response = client.post(f"/api/v1/pages/{PAGE}/panels", json={"panel_number": 1, "scene_description": "Opening scene"})

    assert page_response.status_code == 201
    assert panel_response.status_code == 201
    assert page_query.values["comic_id"] == str(COMIC)
    assert panel_query.values["page_id"] == str(PAGE)


@pytest.mark.parametrize("path,payload", [
    (f"/api/v1/comics/{COMIC}/pages", {"page_number": 6}),
    (f"/api/v1/pages/{PAGE}/panels", {"panel_number": 7}),
    (f"/api/v1/panels/{PANEL}/text-elements", {"element_type": "speech", "content": "Hello"}),
])
def test_invalid_page_panel_and_text_enums_are_rejected(client, path, payload):
    response = client.post(path, json=payload)
    assert response.status_code == 422


def test_duplicate_page_is_reported_as_conflict(client, monkeypatch):
    class ComicQuery:
        def select(self, *args, **kwargs): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def execute(self): return SimpleNamespace(data={"id": str(COMIC)})
    class PageQuery:
        def select(self, *args, **kwargs): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def insert(self, values): return self
        def execute(self): raise RuntimeError("duplicate key value violates unique constraint")
    monkeypatch.setattr(db, "table", lambda name: ComicQuery() if name == "comics" else PageQuery())
    response = client.post(f"/api/v1/comics/{COMIC}/pages", json={"page_number": 1})
    assert response.status_code == 409


def test_cross_comic_panel_character_association_is_rejected(client, monkeypatch):
    class Query:
        def __init__(self, data): self.data = data
        def select(self, *args, **kwargs): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def execute(self): return SimpleNamespace(data=self.data)
    panel_query = Query(panel_row())
    page_query = Query(page_row())
    comic_query = Query({"id": str(COMIC)})
    character_query = Query(character_row(comic_id=OTHER))
    def table(name): return {"comic_panels": panel_query, "comic_pages": page_query, "comics": comic_query, "characters": character_query}[name]
    monkeypatch.setattr(db, "table", table)
    response = client.post(f"/api/v1/panels/{PANEL}/characters", json={"character_id": str(CHARACTER)})
    assert response.status_code == 404


def test_database_failure_is_sanitized(client, monkeypatch):
    monkeypatch.setattr(db, "table", lambda name: (_ for _ in ()).throw(RuntimeError("secret connection string")))
    response = client.get(f"/api/v1/comics/{COMIC}/pages")
    assert response.status_code == 500
    assert "secret connection" not in response.text


@pytest.mark.parametrize('missing', [None, SimpleNamespace(data=None), SimpleNamespace(data=[])])
def test_missing_page_optional_response_is_controlled_404(client, monkeypatch, missing):
    class Query:
        def select(self, *args): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def execute(self): return missing
    monkeypatch.setattr(db, 'table', lambda name: Query())
    response = client.get(f'/api/v1/pages/{PAGE}/panels')
    assert response.status_code == 404
    assert response.json()['error']['code'] == 'resource_not_found'


def test_database_exception_is_not_misreported_as_missing_page(client, monkeypatch):
    class Query:
        def select(self, *args): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def execute(self): raise RuntimeError('database temporarily offline')
    monkeypatch.setattr(db, 'table', lambda name: Query())
    response = client.get(f'/api/v1/pages/{PAGE}/panels')
    assert response.status_code == 500
    assert response.json()['error']['code'] == 'content_read_failed'
    assert 'temporarily offline' not in response.text


def test_existing_page_in_another_owners_comic_stays_hidden(client, monkeypatch):
    class Query:
        def __init__(self, name): self.name = name
        def select(self, *args): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def execute(self): return SimpleNamespace(data=page_row()) if self.name == 'comic_pages' else None
    monkeypatch.setattr(db, 'table', Query)
    assert client.get(f'/api/v1/pages/{PAGE}/panels').status_code == 404
