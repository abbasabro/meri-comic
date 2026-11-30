from pathlib import PurePosixPath
from uuid import UUID

from app.core.errors import AppError
from app.db.supabase import db


class StorageService:
    bucket_name = "comic-assets"

    @classmethod
    def build_user_path(cls, user_id: UUID, comic_id: UUID, category: str, filename: str) -> str:
        if not category or "/" in category or "\\" in category:
            raise AppError("invalid_storage_path", "Invalid storage category")
        name = PurePosixPath(filename)
        if name.name != filename or filename in {"", ".", ".."}:
            raise AppError("invalid_storage_path", "Invalid storage filename")
        return f"{user_id}/{comic_id}/{category}/{filename}"

    @staticmethod
    def _not_found() -> AppError:
        return AppError("asset_not_found", "Asset not found", 404)

    def _get_authorized_asset(self, user_id: UUID, asset_id: UUID) -> dict:
        response = db.table("media_assets").select("id, owner_id, comic_id, bucket_name, storage_path, file_size_bytes").eq("id", str(asset_id)).maybe_single().execute()
        asset = getattr(response, "data", None)
        if not asset or str(asset.get("owner_id")) != str(user_id):
            raise self._not_found()

        comic_id = asset.get("comic_id")
        if comic_id:
            comic_response = db.table("comics").select("owner_id").eq("id", str(comic_id)).maybe_single().execute()
            comic = getattr(comic_response, "data", None)
            if not comic or str(comic.get("owner_id")) != str(user_id):
                raise self._not_found()

        if asset.get("bucket_name") != self.bucket_name or not asset.get("storage_path"):
            raise self._not_found()
        return asset

    def create_signed_url(self, user_id: UUID, asset_id: UUID, expires_in: int = 3600):
        if not 60 <= expires_in <= 86400:
            raise AppError("invalid_expiry", "Signed URL expiry must be between 60 and 86400 seconds")
        asset = self._get_authorized_asset(user_id, asset_id)
        return db.storage_bucket(self.bucket_name).create_signed_url(asset["storage_path"], expires_in)


storage_service = StorageService()
