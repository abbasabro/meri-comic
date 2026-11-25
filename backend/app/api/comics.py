from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from pydantic import ValidationError

from app.core.errors import AppError
from app.core.security import get_current_user
from app.db.supabase import db
from app.schemas.auth import AuthenticatedUser
from app.schemas.comics import ComicCreate, ComicListResponse, ComicResponse, ComicStatus, ComicUpdate, ComicVisibility, ComicVisibilityUpdate


router = APIRouter(prefix="/api/v1/comics", tags=["comics"])


def _row(data):
    if isinstance(data, list):
        return data[0] if data else None
    return data


def _not_found() -> AppError:
    return AppError("comic_not_found", "Comic not found", status_code=404)


def _get_owned(comic_id: UUID, user: AuthenticatedUser) -> dict:
    try:
        response = db.table("comics").select("*").eq("id", str(comic_id)).eq("owner_id", str(user.id)).maybe_single().execute()
    except Exception as exc:
        raise AppError("comic_read_failed", "Unable to retrieve comic", status_code=500) from exc
    row = _row(response.data)
    if not row:
        raise _not_found()
    return row


@router.post("", response_model=ComicResponse, status_code=status.HTTP_201_CREATED)
def create_comic(payload: ComicCreate, user: AuthenticatedUser = Depends(get_current_user)) -> ComicResponse:
    values = payload.model_dump(mode="json")
    values.update({"owner_id": str(user.id), "visibility": ComicVisibility.private.value, "status": ComicStatus.draft.value, "actual_credits": 0})
    try:
        response = db.table("comics").insert(values).select("*").maybe_single().execute()
    except Exception as exc:
        raise AppError("comic_create_failed", "Unable to create comic", status_code=500) from exc
    row = _row(response.data)
    if not row:
        raise AppError("comic_create_failed", "Unable to create comic", status_code=500)
    return ComicResponse.model_validate(row)


@router.get("", response_model=ComicListResponse)
def list_comics(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: ComicStatus | None = Query(default=None, alias="status"),
    visibility: ComicVisibility | None = None,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ComicListResponse:
    try:
        query = db.table("comics").select("*", count="exact").eq("owner_id", str(user.id))
        if status_filter:
            query = query.eq("status", status_filter.value)
        if visibility:
            query = query.eq("visibility", visibility.value)
        response = query.order("updated_at", desc=True).range((page - 1) * page_size, page * page_size - 1).execute()
    except Exception as exc:
        raise AppError("comic_list_failed", "Unable to list comics", status_code=500) from exc
    rows = response.data or []
    return ComicListResponse(items=[ComicResponse.model_validate(row) for row in rows], page=page, page_size=page_size, total=getattr(response, "count", None))


@router.get("/{comic_id}", response_model=ComicResponse)
def get_comic(comic_id: UUID, user: AuthenticatedUser = Depends(get_current_user)) -> ComicResponse:
    return ComicResponse.model_validate(_get_owned(comic_id, user))


@router.post("/{comic_id}/duplicate", response_model=ComicResponse, status_code=status.HTTP_201_CREATED)
def duplicate_comic(comic_id: UUID, user: AuthenticatedUser = Depends(get_current_user)) -> ComicResponse:
    _get_owned(comic_id, user)
    try:
        response = db.rpc("duplicate_comic", {"p_source_comic_id": str(comic_id), "p_owner_id": str(user.id)}).execute()
    except Exception as exc:
        if "P0002" in str(exc) or "source comic not found" in str(exc).lower():
            raise _not_found() from exc
        raise AppError("comic_duplicate_failed", "Unable to duplicate comic", status_code=500) from exc
    new_id = response.data
    if isinstance(new_id, list):
        new_id = new_id[0] if new_id else None
    if isinstance(new_id, dict):
        new_id = new_id.get("duplicate_comic") or new_id.get("id")
    if not new_id:
        raise AppError("comic_duplicate_failed", "Unable to duplicate comic", status_code=500)
    try:
        duplicated = db.table("comics").select("*").eq("id", str(new_id)).eq("owner_id", str(user.id)).maybe_single().execute()
    except Exception as exc:
        raise AppError("comic_duplicate_failed", "Unable to retrieve duplicated comic", status_code=500) from exc
    row = _row(duplicated.data)
    if not row:
        raise AppError("comic_duplicate_failed", "Unable to retrieve duplicated comic", status_code=500)
    return ComicResponse.model_validate(row)


@router.patch("/{comic_id}/visibility", response_model=ComicResponse)
def update_visibility(comic_id: UUID, payload: ComicVisibilityUpdate, user: AuthenticatedUser = Depends(get_current_user)) -> ComicResponse:
    existing = _get_owned(comic_id, user)
    if payload.visibility == ComicVisibility.public and existing.get("status") != ComicStatus.completed.value:
        raise AppError("comic_not_publishable", "Only completed comics can be published", status_code=409)
    values = {
        "visibility": payload.visibility.value,
        "published_at": datetime.now(timezone.utc).isoformat() if payload.visibility == ComicVisibility.public else None,
    }
    try:
        response = db.table("comics").update(values).eq("id", str(comic_id)).eq("owner_id", str(user.id)).select("*").maybe_single().execute()
    except Exception as exc:
        raise AppError("comic_visibility_update_failed", "Unable to update comic visibility", status_code=500) from exc
    row = _row(response.data)
    if not row:
        raise _not_found()
    return ComicResponse.model_validate(row)


@router.patch("/{comic_id}", response_model=ComicResponse)
def update_comic(comic_id: UUID, payload: ComicUpdate, user: AuthenticatedUser = Depends(get_current_user)) -> ComicResponse:
    existing = _get_owned(comic_id, user)
    changes = payload.model_dump(exclude_unset=True, mode="json")
    if any(key != "refined_story" and value is None for key, value in changes.items()):
        raise AppError("invalid_comic_update", "Editable comic fields cannot be null", status_code=422)
    combined = {key: existing.get(key) for key in ComicCreate.model_fields}
    combined.update(changes)
    try:
        validated = ComicCreate.model_validate(combined)
    except ValidationError as exc:
        raise AppError("invalid_comic_update", "Editable comic fields are invalid", status_code=422) from exc
    try:
        response = db.table("comics").update(validated.model_dump(mode="json")).eq("id", str(comic_id)).eq("owner_id", str(user.id)).select("*").maybe_single().execute()
    except Exception as exc:
        raise AppError("comic_update_failed", "Unable to update comic", status_code=500) from exc
    row = _row(response.data)
    if not row:
        raise _not_found()
    return ComicResponse.model_validate(row)


@router.delete("/{comic_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_comic(comic_id: UUID, user: AuthenticatedUser = Depends(get_current_user)) -> None:
    _get_owned(comic_id, user)
    try:
        db.table("comics").delete().eq("id", str(comic_id)).eq("owner_id", str(user.id)).execute()
    except Exception as exc:
        raise AppError("comic_delete_failed", "Unable to delete comic", status_code=500) from exc
