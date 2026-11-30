from uuid import UUID, uuid4
from fastapi import APIRouter, BackgroundTasks, Depends, File, UploadFile

from app.api.comics import _get_owned
from app.api.content import _owned_character, _owned_panel
from app.core.errors import AppError
from app.core.security import get_current_user
from app.db.supabase import db
from app.schemas.ai import RefineRequest, Refinement, StartGeneration, RegenerateRequest
from app.schemas.auth import AuthenticatedUser
from app.services import generation
from app.services.ai_provider import provider, validate_png
from app.services.storage import storage_service

router = APIRouter(prefix="/api/v1", tags=["AI generation"])


@router.post("/ai/refine-story")
def refine_story(payload: RefineRequest, user: AuthenticatedUser = Depends(get_current_user)):
    if payload.comic_id:
        _get_owned(payload.comic_id, user)
    result, usage = provider.text(
        "Refine this story for a comic. Preserve its meaning, named characters and core events. Improve clarity and coherence without adding a different plot. "
        "Return refined_story in the specified input language: english means English; roman_urdu means readable Urdu in Latin letters; "
        "urdu_script means natural Urdu in joined Urdu script, never Latin transliteration. Avoid unnecessary English mixing. Do not translate to a different language. "
        + payload.model_dump_json(exclude={"comic_id"}), Refinement, purpose=f"refinement:{user.id}", output_tokens=6000)
    return {"original_story": payload.original_story, "refined_story": result.refined_story, "usage": usage}


@router.post("/comics/{comic_id}/generate", status_code=202)
def generate(comic_id: UUID, payload: StartGeneration, tasks: BackgroundTasks, user: AuthenticatedUser = Depends(get_current_user)):
    job_id = generation.start(comic_id, user, payload.idempotency_key)
    tasks.add_task(generation.run_job, job_id, user)
    return {"job_id": job_id, "comic_id": str(comic_id)}


@router.get("/generation-jobs/{job_id}")
def job_status(job_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    return generation.status(str(job_id), user)


@router.get("/comics/{comic_id}/generation-jobs")
def comic_jobs(comic_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    _get_owned(comic_id, user)
    found = generation.rows("generation_jobs", comic_id=comic_id, requested_by=user.id)
    return [{"id": j["id"], "status": j["status"], "created_at": j["created_at"]} for j in sorted(found, key=lambda x: x["created_at"], reverse=True)]


@router.post("/panels/{panel_id}/regenerate", status_code=202)
def regenerate(panel_id: UUID, payload: RegenerateRequest, tasks: BackgroundTasks, user: AuthenticatedUser = Depends(get_current_user)):
    _, page = _owned_panel(panel_id, user)
    job_id = generation.start(UUID(page["comic_id"]), user, payload.idempotency_key, panel_id, payload.scene_description)
    tasks.add_task(generation.run_job, job_id, user)
    return {"job_id": job_id, "comic_id": page["comic_id"]}


@router.get("/assets/{asset_id}/signed-url")
def asset_url(asset_id: UUID, user: AuthenticatedUser = Depends(get_current_user)):
    signed = storage_service.create_signed_url(user.id, asset_id)
    return {"url": signed.get("signedURL") or signed.get("signedUrl") or signed.get("signed_url")}


@router.post("/characters/{character_id}/reference-image", status_code=201)
async def upload_reference(character_id: UUID, file: UploadFile = File(...), user: AuthenticatedUser = Depends(get_current_user)):
    character = _owned_character(character_id, user)
    active = generation.rows("generation_jobs", comic_id=character["comic_id"])
    if any(j["status"] in ("queued", "processing") for j in active):
        raise AppError("generation_active", "Wait for generation to finish before changing references.", 409)
    data = await file.read(12 * 1024 * 1024 + 1)
    try:
        validate_png(data)
    except Exception:
        raise AppError("invalid_reference_image", "Upload an 8-bit noninterlaced RGB/RGBA PNG, up to 2048 square and 12 MiB.", 422) from None
    asset = generation.store_image(user, character["comic_id"], data, "character_reference")
    db.table("character_reference_images").insert({"id": str(uuid4()), "character_id": str(character_id), "asset_id": asset}).execute()
    return {"asset_id": asset}
