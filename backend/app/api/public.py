from uuid import UUID

from fastapi import APIRouter, Query

from app.core.errors import AppError
from app.db.supabase import db
from app.schemas.comics import ComicGenre, ComicResponse, ComicStatus, PublicComicResponse, PublicPageResponse, PublicPanelResponse
from app.schemas.content import CharacterResponse, PageResponse, PanelResponse, TextElementResponse

router = APIRouter(prefix="/api/v1", tags=["public-comics"])


def _one(data):
    return data[0] if isinstance(data, list) and data else data


def _public_comic(comic_id: UUID):
    try:
        response = db.table("comics").select("*").eq("id", str(comic_id)).eq("visibility", "public").eq("status", "completed").maybe_single().execute()
    except Exception as exc:
        raise AppError("public_comic_read_failed", "Unable to retrieve public comic", status_code=500) from exc
    row = _one(getattr(response, "data", None))
    if not row:
        raise AppError("public_comic_not_found", "Comic not found", status_code=404)
    return row


@router.get("/explore/comics")
def explore_comics(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: str | None = None,
    genre: ComicGenre | None = None,
    art_style: str | None = None,
    sort: str = Query(default="published", pattern="^(published|title)$"),
):
    try:
        query = db.table("comics").select("*", count="exact").eq("visibility", "public").eq("status", "completed")
        if search:
            query = query.ilike("title", f"%{search}%")
        if genre:
            query = query.eq("genre", genre.value)
        if art_style:
            query = query.eq("art_style", art_style)
        query = query.order("published_at" if sort == "published" else "title", desc=sort == "published")
        response = query.range((page - 1) * page_size, page * page_size - 1).execute()
    except Exception as exc:
        raise AppError("explore_read_failed", "Unable to load public comics", status_code=500) from exc
    return {"items": [ComicResponse.model_validate(row) for row in (getattr(response, "data", None) or [])], "page": page, "page_size": page_size, "total": getattr(response, "count", None)}


@router.get("/public/comics/{comic_id}", response_model=PublicComicResponse)
def public_comic_reader(comic_id: UUID):
    comic = _public_comic(comic_id)
    try:
        characters = db.table("characters").select("*").eq("comic_id", str(comic_id)).order("created_at").execute().data or []
        pages = db.table("comic_pages").select("*").eq("comic_id", str(comic_id)).order("page_number").execute().data or []
        public_pages = []
        for page in pages:
            panels = db.table("comic_panels").select("*").eq("page_id", page["id"]).order("panel_number").execute().data or []
            public_panels = []
            for panel in panels:
                links = db.table("panel_characters").select("character_id").eq("panel_id", panel["id"]).execute().data or []
                character_ids = {str(link["character_id"]) for link in links}
                panel_characters = [character for character in characters if str(character["id"]) in character_ids]
                text = db.table("panel_text_elements").select("*").eq("panel_id", panel["id"]).order("reading_order").execute().data or []
                public_panels.append({**PanelResponse.model_validate(panel).model_dump(mode="json"), "characters": [CharacterResponse.model_validate(character).model_dump(mode="json") for character in panel_characters], "text_elements": [TextElementResponse.model_validate(element).model_dump(mode="json") for element in text]})
            public_pages.append({**PageResponse.model_validate(page).model_dump(mode="json"), "panels": public_panels})
    except Exception as exc:
        raise AppError("public_comic_read_failed", "Unable to retrieve public comic", status_code=500) from exc
    return {**ComicResponse.model_validate(comic).model_dump(mode="json"), "characters": [CharacterResponse.model_validate(character).model_dump(mode="json") for character in characters], "pages": public_pages}
