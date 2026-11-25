from types import SimpleNamespace
from uuid import uuid4

import pytest

from app.core.errors import AppError
from app.services import storage as storage_module
from app.services.storage import StorageService


class FakeQuery:
    def __init__(self, data):
        self.data = data

    def select(self, *_):
        return self

    def eq(self, *_):
        return self

    def maybe_single(self):
        return self

    def execute(self):
        return SimpleNamespace(data=self.data)


class FakeBucket:
    def create_signed_url(self, path, expires_in):
        return {"signedURL": f"signed://{path}?expires={expires_in}"}


class FakeDb:
    def __init__(self, asset, comic):
        self.asset = asset
        self.comic = comic

    def table(self, name):
        return FakeQuery(self.asset if name == "media_assets" else self.comic)

    def storage_bucket(self, _):
        return FakeBucket()


def test_owned_asset_can_create_signed_url(monkeypatch):
    user_id = uuid4()
    comic_id = uuid4()
    asset_id = uuid4()
    monkeypatch.setattr(storage_module, "db", FakeDb(
        {"id": str(asset_id), "owner_id": str(user_id), "comic_id": str(comic_id), "bucket_name": "comic-assets", "storage_path": f"{user_id}/{comic_id}/pages/panel.png"},
        {"owner_id": str(user_id)},
    ))

    result = StorageService().create_signed_url(user_id, asset_id)

    assert result["signedURL"].startswith("signed://")


def test_other_users_asset_is_not_revealed(monkeypatch):
    user_id = uuid4()
    owner_id = uuid4()
    asset_id = uuid4()
    monkeypatch.setattr(storage_module, "db", FakeDb(
        {"id": str(asset_id), "owner_id": str(owner_id), "comic_id": None, "bucket_name": "comic-assets", "storage_path": f"{owner_id}/comic/pages/panel.png"},
        None,
    ))

    with pytest.raises(AppError) as error:
        StorageService().create_signed_url(user_id, asset_id)

    assert error.value.status_code == 404
    assert error.value.message == "Asset not found"


def test_nonexistent_asset_is_not_revealed(monkeypatch):
    monkeypatch.setattr(storage_module, "db", FakeDb(None, None))

    with pytest.raises(AppError) as error:
        StorageService().create_signed_url(uuid4(), uuid4())

    assert error.value.status_code == 404


@pytest.mark.parametrize("expires_in", [59, 86401])
def test_signed_url_expiration_bounds_are_enforced(expires_in):
    with pytest.raises(AppError) as error:
        StorageService().create_signed_url(uuid4(), uuid4(), expires_in)

    assert error.value.code == "invalid_expiry"
