from uuid import UUID

from fastapi import APIRouter, Depends, status
from pydantic import ValidationError

from app.core.errors import AppError
from app.api.comics import _assert_mutable
from app.core.security import get_current_user
from app.db.supabase import db
from app.schemas.auth import AuthenticatedUser
from app.schemas.content import (
    CharacterCreate, CharacterResponse, CharacterUpdate, PageCreate, PageResponse, PageUpdate,
    PanelCharacterRequest, PanelCharacterResponse, PanelCreate, PanelResponse, PanelUpdate,
    TextElementCreate, TextElementResponse, TextElementUpdate,
)

router = APIRouter(prefix="/api/v1", tags=["comic-content"])


def _one(data):
    return data[0] if isinstance(data, list) and data else data


def _not_found(code: str, message: str):
    return AppError(code, message, status_code=404)


def _read(table: str, record_id: UUID, fields="*"):
    try:
        response = db.table(table).select(fields).eq("id", str(record_id)).maybe_single().execute()
    except Exception as exc:
        raise AppError("content_read_failed", "Unable to retrieve resource", status_code=500) from exc
    row = _one(getattr(response, "data", None))
    if not row:
        raise _not_found("resource_not_found", "Resource not found")
    return row


def _owned_comic(comic_id: UUID, user: AuthenticatedUser, writing=False):
    try:
        response = db.table("comics").select("id,status,visibility").eq("id", str(comic_id)).eq("owner_id", str(user.id)).maybe_single().execute()
    except Exception as exc:
        raise AppError("content_read_failed", "Unable to retrieve resource", status_code=500) from exc
    if not _one(getattr(response, "data", None)):
        raise _not_found("comic_not_found", "Comic not found")
    if writing:
        _assert_mutable(_one(response.data))
    return comic_id


def _owned_character(character_id: UUID, user: AuthenticatedUser, writing=False):
    row = _read("characters", character_id)
    _owned_comic(UUID(str(row["comic_id"])), user, writing=writing)
    return row


def _owned_page(page_id: UUID, user: AuthenticatedUser, writing=False):
    row = _read("comic_pages", page_id)
    _owned_comic(UUID(str(row["comic_id"])), user, writing=writing)
    return row


def _owned_panel(panel_id: UUID, user: AuthenticatedUser, writing=False):
    row = _read("comic_panels", panel_id)
    page = _owned_page(UUID(str(row["page_id"])), user, writing=writing)
    return row, page


def _owned_text(element_id: UUID, user: AuthenticatedUser, writing=False):
    row = _read("panel_text_elements", element_id)
    _owned_panel(UUID(str(row["panel_id"])), user, writing=writing)
    return row


def _db_error(code: str, message: str, exc: Exception):
    if "duplicate" in str(exc).lower() or "23505" in str(exc):
        raise AppError("resource_conflict", "Resource already exists", status_code=409) from exc
    raise AppError(code, message, status_code=500) from exc


@router.post("/comics/{comic_id}/characters", response_model=CharacterResponse, status_code=status.HTTP_201_CREATED)
def create_character(comic_id: UUID, payload: CharacterCreate, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_comic(comic_id, user, writing=True)
    try:
        response = db.table("characters").insert({**payload.model_dump(mode="json"), "comic_id": str(comic_id)}).select("*").maybe_single().execute()
    except Exception as exc:
        _db_error("character_create_failed", "Unable to create character", exc)
    row = _one(getattr(response, "data", None))
    if not row:
        raise AppError("character_create_failed", "Unable to create character", status_code=500)
    return CharacterResponse.model_validate(row)


@router.get("/comics/{comic_id}/characters", response_model=list[CharacterResponse])
def list_characters(comic_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_comic(comic_id, user)
    try:
        response = db.table("characters").select("*").eq("comic_id", str(comic_id)).order("created_at").execute()
    except Exception as exc:
        _db_error("character_list_failed", "Unable to list characters", exc)
    return [CharacterResponse.model_validate(row) for row in (response.data or [])]


@router.get("/characters/{character_id}", response_model=CharacterResponse)
def get_character(character_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    return CharacterResponse.model_validate(_owned_character(character_id, user))


@router.patch("/characters/{character_id}", response_model=CharacterResponse)
def update_character(character_id: UUID, payload: CharacterUpdate, user: AuthenticatedUser = Depends(get_current_user)):
    existing = _owned_character(character_id, user, writing=True)
    changes = payload.model_dump(exclude_unset=True, mode="json")
    if not changes:
        return CharacterResponse.model_validate(existing)
    merged = {key: existing.get(key) for key in CharacterCreate.model_fields}
    merged.update(changes)
    try:
        values = CharacterCreate.model_validate(merged).model_dump(mode="json")
        response = db.table("characters").update(values).eq("id", str(character_id)).select("*").maybe_single().execute()
    except ValidationError as exc:
        raise AppError("invalid_character_update", "Character fields are invalid", status_code=422) from exc
    except Exception as exc:
        _db_error("character_update_failed", "Unable to update character", exc)
    return CharacterResponse.model_validate(_one(response.data))


@router.delete("/characters/{character_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_character(character_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_character(character_id, user, writing=True)
    try:
        db.table("characters").delete().eq("id", str(character_id)).execute()
    except Exception as exc:
        _db_error("character_delete_failed", "Unable to delete character", exc)


@router.post("/comics/{comic_id}/pages", response_model=PageResponse, status_code=status.HTTP_201_CREATED)
def create_page(comic_id: UUID, payload: PageCreate, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_comic(comic_id, user, writing=True)
    try:
        response = db.table("comic_pages").insert({**payload.model_dump(mode="json"), "comic_id": str(comic_id)}).select("*").maybe_single().execute()
    except Exception as exc:
        _db_error("page_create_failed", "Unable to create page", exc)
    row = _one(getattr(response, "data", None))
    if not row:
        raise AppError("page_create_failed", "Unable to create page", status_code=500)
    return PageResponse.model_validate(row)


@router.get("/comics/{comic_id}/pages", response_model=list[PageResponse])
def list_pages(comic_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_comic(comic_id, user)
    try:
        response = db.table("comic_pages").select("*").eq("comic_id", str(comic_id)).order("page_number").execute()
    except Exception as exc:
        _db_error("page_list_failed", "Unable to list pages", exc)
    return [PageResponse.model_validate(row) for row in (response.data or [])]


@router.get("/pages/{page_id}", response_model=PageResponse)
def get_page(page_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    return PageResponse.model_validate(_owned_page(page_id, user))


@router.patch("/pages/{page_id}", response_model=PageResponse)
def update_page(page_id: UUID, payload: PageUpdate, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_page(page_id, user, writing=True)
    changes = payload.model_dump(exclude_unset=True, mode="json")
    if not changes:
        return PageResponse.model_validate(_read("comic_pages", page_id))
    try:
        response = db.table("comic_pages").update(changes).eq("id", str(page_id)).select("*").maybe_single().execute()
    except Exception as exc:
        _db_error("page_update_failed", "Unable to update page", exc)
    return PageResponse.model_validate(_one(response.data))


@router.delete("/pages/{page_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_page(page_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_page(page_id, user, writing=True)
    try:
        db.table("comic_pages").delete().eq("id", str(page_id)).execute()
    except Exception as exc:
        _db_error("page_delete_failed", "Unable to delete page", exc)


@router.post("/pages/{page_id}/panels", response_model=PanelResponse, status_code=status.HTTP_201_CREATED)
def create_panel(page_id: UUID, payload: PanelCreate, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_page(page_id, user, writing=True)
    try:
        response = db.table("comic_panels").insert({**payload.model_dump(mode="json"), "page_id": str(page_id)}).select("*").maybe_single().execute()
    except Exception as exc:
        _db_error("panel_create_failed", "Unable to create panel", exc)
    row = _one(getattr(response, "data", None))
    if not row:
        raise AppError("panel_create_failed", "Unable to create panel", status_code=500)
    return PanelResponse.model_validate(row)


@router.get("/pages/{page_id}/panels", response_model=list[PanelResponse])
def list_panels(page_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_page(page_id, user)
    try:
        response = db.table("comic_panels").select("*").eq("page_id", str(page_id)).order("panel_number").execute()
    except Exception as exc:
        _db_error("panel_list_failed", "Unable to list panels", exc)
    return [PanelResponse.model_validate(row) for row in (response.data or [])]


@router.get("/panels/{panel_id}", response_model=PanelResponse)
def get_panel(panel_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    row, _ = _owned_panel(panel_id, user)
    return PanelResponse.model_validate(row)


@router.patch("/panels/{panel_id}", response_model=PanelResponse)
def update_panel(panel_id: UUID, payload: PanelUpdate, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_panel(panel_id, user, writing=True)
    changes = payload.model_dump(exclude_unset=True, mode="json")
    if not changes:
        return PanelResponse.model_validate(_read("comic_panels", panel_id))
    try:
        response = db.table("comic_panels").update(changes).eq("id", str(panel_id)).select("*").maybe_single().execute()
    except Exception as exc:
        _db_error("panel_update_failed", "Unable to update panel", exc)
    return PanelResponse.model_validate(_one(response.data))


@router.delete("/panels/{panel_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_panel(panel_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_panel(panel_id, user, writing=True)
    try:
        db.table("comic_panels").delete().eq("id", str(panel_id)).execute()
    except Exception as exc:
        _db_error("panel_delete_failed", "Unable to delete panel", exc)


@router.post("/panels/{panel_id}/characters", response_model=PanelCharacterResponse, status_code=status.HTTP_201_CREATED)
def attach_character(panel_id: UUID, payload: PanelCharacterRequest, user: AuthenticatedUser = Depends(get_current_user)):
    _, page = _owned_panel(panel_id, user, writing=True)
    character = _owned_character(payload.character_id, user, writing=True)
    if str(character["comic_id"]) != str(page["comic_id"]):
        raise _not_found("character_not_found", "Character not found")
    values = {"panel_id": str(panel_id), "character_id": str(payload.character_id)}
    try:
        response = db.table("panel_characters").insert(values).select("*").maybe_single().execute()
    except Exception as exc:
        _db_error("panel_character_create_failed", "Unable to associate character", exc)
    return PanelCharacterResponse.model_validate(_one(response.data) or values)


@router.get("/panels/{panel_id}/characters", response_model=list[CharacterResponse])
def list_panel_characters(panel_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    _, page = _owned_panel(panel_id, user)
    try:
        links = db.table("panel_characters").select("character_id").eq("panel_id", str(panel_id)).execute().data or []
        if not links:
            return []
        response = db.table("characters").select("*").eq("comic_id", str(page["comic_id"])).in_("id", [link["character_id"] for link in links]).execute()
    except Exception as exc:
        _db_error("panel_character_list_failed", "Unable to list panel characters", exc)
    return [CharacterResponse.model_validate(row) for row in (response.data or [])]


@router.delete("/panels/{panel_id}/characters/{character_id}", status_code=status.HTTP_204_NO_CONTENT)
def detach_character(panel_id: UUID, character_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    _, page = _owned_panel(panel_id, user, writing=True)
    character = _owned_character(character_id, user, writing=True)
    if str(character["comic_id"]) != str(page["comic_id"]):
        raise _not_found("character_not_found", "Character not found")
    try:
        db.table("panel_characters").delete().eq("panel_id", str(panel_id)).eq("character_id", str(character_id)).execute()
    except Exception as exc:
        _db_error("panel_character_delete_failed", "Unable to remove character", exc)


@router.post("/panels/{panel_id}/text-elements", response_model=TextElementResponse, status_code=status.HTTP_201_CREATED)
def create_text_element(panel_id: UUID, payload: TextElementCreate, user: AuthenticatedUser = Depends(get_current_user)):
    _, page = _owned_panel(panel_id, user, writing=True)
    if payload.character_id:
        character = _owned_character(payload.character_id, user, writing=True)
        if str(character["comic_id"]) != str(page["comic_id"]):
            raise _not_found("character_not_found", "Character not found")
    try:
        response = db.table("panel_text_elements").insert({**payload.model_dump(mode="json"), "panel_id": str(panel_id)}).select("*").maybe_single().execute()
    except Exception as exc:
        _db_error("text_element_create_failed", "Unable to create text element", exc)
    return TextElementResponse.model_validate(_one(response.data))


@router.get("/panels/{panel_id}/text-elements", response_model=list[TextElementResponse])
def list_text_elements(panel_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_panel(panel_id, user)
    try:
        response = db.table("panel_text_elements").select("*").eq("panel_id", str(panel_id)).order("reading_order").execute()
    except Exception as exc:
        _db_error("text_element_list_failed", "Unable to list text elements", exc)
    return [TextElementResponse.model_validate(row) for row in (response.data or [])]


@router.patch("/panel-text-elements/{element_id}", response_model=TextElementResponse)
def update_text_element(element_id: UUID, payload: TextElementUpdate, user: AuthenticatedUser = Depends(get_current_user)):
    existing = _owned_text(element_id, user, writing=True)
    changes = payload.model_dump(exclude_unset=True, mode="json")
    if "character_id" in changes and changes["character_id"]:
        _, page = _owned_panel(UUID(str(existing["panel_id"])), user, writing=True)
        character = _owned_character(UUID(changes["character_id"]), user, writing=True)
        if str(character["comic_id"]) != str(page["comic_id"]):
            raise _not_found("character_not_found", "Character not found")
    if not changes:
        return TextElementResponse.model_validate(existing)
    try:
        response = db.table("panel_text_elements").update(changes).eq("id", str(element_id)).select("*").maybe_single().execute()
    except Exception as exc:
        _db_error("text_element_update_failed", "Unable to update text element", exc)
    return TextElementResponse.model_validate(_one(response.data))


@router.delete("/panel-text-elements/{element_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_text_element(element_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    _owned_text(element_id, user, writing=True)
    try:
        db.table("panel_text_elements").delete().eq("id", str(element_id)).execute()
    except Exception as exc:
        _db_error("text_element_delete_failed", "Unable to delete text element", exc)
