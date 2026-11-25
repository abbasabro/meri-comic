from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient
import pytest

from app.core.security import get_current_user
from app.db.supabase import db
from app.main import app
from app.schemas.auth import AuthenticatedUser
from tests.test_comics import comic_row


OWNER = uuid4()
COMIC = uuid4()


@pytest.fixture
def owner_client():
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id=OWNER, email="owner@example.com", role="authenticated")
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()


def test_owner_can_publish_completed_comic(owner_client, monkeypatch):
    row = comic_row(owner_id=OWNER, comic_id=COMIC)
    row["status"] = "completed"
    row["visibility"] = "private"

    class Query:
        def select(self, *args, **kwargs): return self
        def eq(self, *args): return self
        def update(self, values): self.values = values; return self
        def maybe_single(self): return self
        def execute(self): return SimpleNamespace(data=row if not hasattr(self, "values") else {**row, **self.values})
    query = Query()
    monkeypatch.setattr(db, "table", lambda name: query)
    response = owner_client.patch(f"/api/v1/comics/{COMIC}/visibility", json={"visibility": "public"})
    assert response.status_code == 200
    assert query.values["visibility"] == "public"
    assert query.values["published_at"]


@pytest.mark.parametrize("status", ["draft", "queued", "processing", "failed"])
def test_incomplete_comic_cannot_be_published(owner_client, monkeypatch, status):
    row = comic_row(owner_id=OWNER, comic_id=COMIC)
    row["status"] = status
    monkeypatch.setattr(db, "table", lambda name: SimpleNamespace(select=lambda *args, **kwargs: SimpleNamespace(eq=lambda *args: SimpleNamespace(eq=lambda *args: SimpleNamespace(maybe_single=lambda: SimpleNamespace(execute=lambda: SimpleNamespace(data=row)))))))
    response = owner_client.patch(f"/api/v1/comics/{COMIC}/visibility", json={"visibility": "public"})
    assert response.status_code == 409
    assert "Only completed comics" in response.json()["error"]["message"]


def test_non_owner_cannot_change_visibility(owner_client, monkeypatch):
    query = SimpleNamespace(select=lambda *args, **kwargs: SimpleNamespace(eq=lambda *args: SimpleNamespace(eq=lambda *args: SimpleNamespace(maybe_single=lambda: SimpleNamespace(execute=lambda: SimpleNamespace(data=None))))))
    monkeypatch.setattr(db, "table", lambda name: query)
    response = owner_client.patch(f"/api/v1/comics/{COMIC}/visibility", json={"visibility": "public"})
    assert response.status_code == 404


def test_owner_can_unpublish_public_comic(owner_client, monkeypatch):
    row = comic_row(owner_id=OWNER, comic_id=COMIC)
    row["status"] = "completed"
    row["visibility"] = "public"
    row["published_at"] = "2026-01-01T00:00:00+00:00"
    class Query:
        def select(self, *args, **kwargs): return self
        def eq(self, *args): return self
        def update(self, values): self.values = values; return self
        def maybe_single(self): return self
        def execute(self): return SimpleNamespace(data={"id": str(COMIC)} if not hasattr(self, "values") else {**row, **self.values})
    query = Query()
    monkeypatch.setattr(db, "table", lambda name: query)
    response = owner_client.patch(f"/api/v1/comics/{COMIC}/visibility", json={"visibility": "private"})
    assert response.status_code == 200
    assert query.values == {"visibility": "private", "published_at": None}


def test_anonymous_public_reader_and_explore_filter_incomplete_content(monkeypatch):
    public = comic_row(owner_id=OWNER, comic_id=COMIC)
    public["status"] = "completed"
    public["visibility"] = "public"
    public["published_at"] = "2026-01-01T00:00:00+00:00"
    private = {**public, "id": str(uuid4()), "visibility": "private"}

    class Query:
        def __init__(self, data): self.data = data; self.filters = []
        def select(self, *args, **kwargs): return self
        def eq(self, key, value): self.filters.append((key, value)); return self
        def ilike(self, *args): return self
        def order(self, *args, **kwargs): return self
        def range(self, *args): return self
        def maybe_single(self): return self
        def execute(self):
            data = self.data
            if isinstance(data, list):
                visibility = next((value for key, value in reversed(self.filters) if key == "visibility"), None)
                status = next((value for key, value in reversed(self.filters) if key == "status"), None)
                requested_id = next((value for key, value in reversed(self.filters) if key == "id"), None)
                data = [row for row in data if (visibility is None or row["visibility"] == visibility) and (status is None or row["status"] == status) and (requested_id is None or row["id"] == requested_id)]
            return SimpleNamespace(data=data, count=len(data) if isinstance(data, list) else None)
    comics = Query([public, private])
    empty = Query([])
    monkeypatch.setattr(db, "table", lambda name: comics if name == "comics" else empty)
    app.dependency_overrides.clear()
    client = TestClient(app)
    explore = client.get("/api/v1/explore/comics")
    reader = client.get(f"/api/v1/public/comics/{COMIC}")
    private_reader = client.get(f"/api/v1/public/comics/{private['id']}")
    assert explore.status_code == 200
    assert len(explore.json()["items"]) == 1
    assert "public" in [value for key, value in comics.filters if key == "visibility"]
    assert reader.status_code == 200
    assert private_reader.status_code == 404
