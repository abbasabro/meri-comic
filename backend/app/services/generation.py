"""Persisted jobs, private assets, sequential background generation and interruption recovery."""
from datetime import datetime, timezone
import json
import logging
import re
from threading import Lock
from uuid import UUID, uuid4

from app.api.comics import _get_owned
from app.core.errors import AppError
from app.db.supabase import db
from app.schemas.auth import AuthenticatedUser
from app.schemas.ai import Storyboard
from app.schemas.comics import ComicCreate
from app.services.ai_provider import ensure_enabled, provider, validate_png
from app.services.storage import storage_service
from app.services.ai_readiness import ensure_database_ready
from app.services.database_diagnostics import CONTEXT, classify

BOOT = datetime.now(timezone.utc)
INSTANCE = str(uuid4())
WORKER_LOCK = Lock()
RUNNING: set[str] = set()
logger = logging.getLogger(__name__)
RPC_CONTEXT = CONTEXT


def database_diagnostic(name, params, exc):
    """Allowlisted identifiers/categories only; never log DB bodies or parameters."""
    code, http_status, category, _ = classify(exc)
    missing = code in {'PGRST202', '42883'}
    def identifier(key):
        try:
            return str(UUID(str(params.get(key) or (RPC_CONTEXT.get() or {}).get(key))))
        except (ValueError, TypeError):
            return None
    stage = params.get('p_stage')
    stage = stage if stage in {'story_planning', 'storyboarding', 'character_preparation', 'image_generation', 'page_assembly', 'saving'} else (
        'completed' if name in {'finish_ai_job', 'complete_ai_panel_regeneration'} and params.get('p_success', True) else 'unknown')
    if stage == 'unknown':
        stage = (RPC_CONTEXT.get() or {}).get('stage', 'unknown')
    match = re.search(r'constraint "((?:generation_jobs|comics|comic_panels)_[a-z0-9_]{1,80})"', str(exc))
    logger.error('AI database operation failed operation=%s job_id=%s target_panel_id=%s code=%s http_status=%s stage=%s details=%s constraint=%s',
                 name, identifier('p_job'), identifier('p_panel'), code, http_status, stage, category, match.group(1) if match else 'unavailable')
    return missing


def rows(table, **filters):
    query = db.table(table).select("*")
    for key, value in filters.items():
        query = query.eq(key, str(value))
    return query.execute().data or []


def update(table, record_id, values):
    db.table(table).update(values).eq("id", str(record_id)).execute()


def rpc(name, params):
    try:
        response = db.rpc(name, params).execute()
        return getattr(response, 'data', None)  # Void RPCs may return no wrapper.
    except Exception as exc:
        missing = database_diagnostic(name, params, exc)
        message = str(exc)
        for marker, code, text in (
            ("insufficient_credits", 402, "Insufficient application credits."),
            ("generation_active", 409, "A generation job is already active for this comic."),
            ("use_panel_regeneration", 409, "This comic has artwork. Regenerate individual panels to preserve it."),
            ("idempotency_conflict", 409, "This request key is already used by another operation."),
            ("stale_worker", 409, "This worker no longer owns the generation job."),
            ("job_not_active", 409, "The generation job is no longer active."),
            ("duplicate_character_names", 422, "Character names must be unique before generating a storyboard."),
            ("duplicate_or_invalid_character_names", 422, "Character names must be unique and nonempty before generating a storyboard."),
        ):
            if marker in message:
                raise AppError(marker, text, code) from None
        if missing:
            raise AppError('ai_rpc_missing', f'Generation database function or signature is unavailable ({name}). Apply the required incremental migration and refresh the API schema cache.', 503) from None
        raise AppError("ai_database_operation_failed", f"Generation database operation failed during {name}. Saved artwork is preserved; reload the saved panel and check backend diagnostics. Do not generate again automatically.", 503) from None


def panels(comic_id):
    result = []
    for page in sorted(rows("comic_pages", comic_id=comic_id), key=lambda x: x["page_number"]):
        for panel in sorted(rows("comic_panels", page_id=page["id"]), key=lambda x: x["panel_number"]):
            result.append({**panel, "page_number": page["page_number"]})
    return result


def job_owned(job_id, user):
    found = rows("generation_jobs", id=job_id, requested_by=user.id)
    if not found:
        raise AppError("job_not_found", "Generation job not found", 404)
    _get_owned(UUID(found[0]["comic_id"]), user)
    return found[0]


def progress(job_id, stage, percent, user, *, claim=False):
    if RPC_CONTEXT.get():
        RPC_CONTEXT.set({**RPC_CONTEXT.get(), 'stage': stage})
    return rpc("advance_ai_job", {"p_job": str(job_id), "p_user": str(user.id), "p_worker": INSTANCE,
                                  "p_stage": stage, "p_progress": percent, "p_claim": claim})


def store_image(user, comic_id, data, asset_type):
    _get_owned(UUID(str(comic_id)), user)
    width, height = validate_png(data)
    asset_id = str(uuid4())
    path = storage_service.build_user_path(user.id, UUID(str(comic_id)), asset_type, f"{asset_id}.png")
    bucket = db.storage_bucket("comic-assets")
    bucket.upload(path, data, {"content-type": "image/png", "upsert": "false"})
    try:
        db.table("media_assets").insert({"id": asset_id, "owner_id": str(user.id), "comic_id": str(comic_id),
            "asset_type": asset_type, "bucket_name": "comic-assets", "storage_path": path,
            "mime_type": "image/png", "file_size_bytes": len(data), "width": width, "height": height}).execute()
    except Exception:
        # Only remove this call's newly created object; never touch existing artwork.
        bucket.remove([path])
        raise
    return asset_id


def reference_for(user, comic_id, character):
    # Most recent owner upload supersedes older references, without deleting history.
    links = sorted(rows("character_reference_images", character_id=character["id"]),
                   key=lambda link: (link.get('created_at') or '', str(link.get('id', ''))), reverse=True)
    for link in links:
        asset = storage_service._get_authorized_asset(user.id, UUID(link["asset_id"]))
        if str(asset.get("comic_id")) != str(comic_id):
            raise AppError("invalid_character_reference", "Character reference belongs to a different comic.", 422)
        if (asset.get("file_size_bytes") or 0) > 12 * 1024 * 1024:
            raise AppError("invalid_character_reference", "Character reference exceeds the supported size.", 422)
        data = db.storage_bucket("comic-assets").download(asset["storage_path"])
        validate_png(data)
        return data
    return None


def visual_profile(character):
    return {key: character.get(key) for key in ("name", "role", "appearance", "hair", "eyes", "clothing", "distinctive_features", "personality", "abilities")}


def prepare_references(user, comic, characters, job):
    references = {}
    for character in characters:
        existing = reference_for(user, comic["id"], character)
        if existing is None:
            ensure_database_ready()
            progress(job["id"], "character_preparation", 15, user)
            image, _ = provider.image(
                "Create a reusable full-body character reference, neutral pose, uncluttered plain background. "
                "No writing, speech bubbles or captions. Style: " + comic["art_style"] + ". Stable identity: " + json.dumps(visual_profile(character), ensure_ascii=False),
                [], purpose=f"character-reference:{comic['id']}:{character['id']}")
            progress(job["id"], "character_preparation", 15, user)
            asset = store_image(user, comic["id"], image, "character_reference")
            db.table("character_reference_images").insert({"id": str(uuid4()), "character_id": character["id"], "asset_id": asset}).execute()
            existing = image
        references[character["id"]] = existing
    return references


def render_panel(user, comic, panel, characters, references, scene=None, *, job, narrative=None):
    names = {c["id"]: c for c in characters}
    links = rows("panel_characters", panel_id=panel["id"])
    if any(link["character_id"] not in names for link in links):
        raise AppError("invalid_panel_character", "A panel references a character outside this comic.", 422)
    participants = [names[link["character_id"]] for link in links if link["character_id"] in names]
    selected = [references[c["id"]] for c in participants if c["id"] in references]
    context = {"scene": scene or panel.get("scene_description"), "composition": (panel.get("layout_config") or {}).get("composition"),
               "art_style": comic["art_style"], "genre": comic["genre"], "characters": [visual_profile(c) for c in participants],
               "narrative_continuity": narrative}
    params = {"p_job": job["id"], "p_user": str(user.id), "p_worker": INSTANCE, "p_panel": panel["id"]}
    rpc("save_ai_panel", {**params, "p_state": "processing"})
    try:
        ensure_database_ready()
        data, _ = provider.image(
            "Draw one comic panel. Match each character to the corresponding ordered reference image and preserve face, hair, clothing and distinctive features. "
            "Use the surrounding storyboard only for continuity of location, objects, clothing, actions and emotion; draw ONLY the current scene. "
            "Keep style and visual continuity. Artwork only: NO text, letters, dialogue, captions or speech bubbles. Scene data: " + json.dumps(context, ensure_ascii=False),
            selected, purpose=f"panel:{comic['id']}:{panel['id']}")
        asset = store_image(user, comic["id"], data, "panel_artwork")
        # Old artwork pointer remains valid until this final successful write.
        if job.get('job_type') == 'panel_regeneration':
            # One database transaction attaches replacement AND settles the job.
            rpc('complete_ai_panel_regeneration', {**params, 'p_asset': asset, 'p_scene': scene})
        else:
            rpc("save_ai_panel", {**params, "p_state": "completed", "p_asset": asset, "p_scene": scene})
    except Exception:
        try:
            rpc("save_ai_panel", {**params, "p_state": "failed"})
        except AppError:
            # A terminal job must not be modified by cleanup from an old worker.
            pass
        raise


def finish(job, user, success, charge, error=None, *, recovery=False):
    token = RPC_CONTEXT.set({**(RPC_CONTEXT.get() or {}), 'p_job': job['id'], 'p_panel': job.get('target_panel_id')})
    try:
        rpc("finish_ai_job", {"p_job": job["id"], "p_user": str(user.id), "p_success": success,
                              "p_charge": min(charge, job["estimated_credits"]), "p_error": error,
                              "p_worker": INSTANCE, "p_recovery": recovery})
    finally:
        RPC_CONTEXT.reset(token)


def run_job(job_id: str, user: AuthenticatedUser):
    # One process / one worker. Lock avoids simultaneous paid calls from different jobs.
    with WORKER_LOCK:
        job = job_owned(job_id, user)
        if job["status"] != "queued":
            return
        RUNNING.add(job_id)
        token = RPC_CONTEXT.set({'p_job': job_id, 'p_panel': job.get('target_panel_id')})
        try:
            claimed = progress(job_id, "story_planning", 1, user, claim=True)
        except Exception:
            RUNNING.discard(job_id)
            RPC_CONTEXT.reset(token)
            raise
        if not claimed:
            RUNNING.discard(job_id)
            RPC_CONTEXT.reset(token)
            return
        charge = 0
        try:
            ensure_database_ready()
            comic = _get_owned(UUID(job["comic_id"]), user)
            characters = rows("characters", comic_id=comic["id"])
            if job["job_type"] == "full_comic":
                progress(job_id, "storyboarding", 5, user)
                prompt = (
                    "Plan a coherent multi-page comic using precisely the requested pages and independent panel counts. "
                    "Plan the entire narrative before artwork: establish locations, objects and clothing, carry actions and emotions across page boundaries, "
                    "use logical transitions, and resolve the story with a coherent ending in the final panel. Include recurring environment/object details in scene descriptions. "
                    "Preserve provided character names and profiles; if none are provided, extract up to six from the story. "
                    "Do not introduce additional named characters when profiles exist. Text must use dialogue_language, independent of input_language. "
                    "Apply that language to ALL dialogue and narration: english is English; roman_urdu is readable Latin-script Urdu; "
                    "urdu_script is natural Urdu script, never Roman Urdu. Avoid unnecessary English mixing. Keep overlays concise enough to fit the panel. "
                    "Composition is panel-level camera/lighting/staging. style_config.subtype describes speech presentation only, null for captions. "
                    "Use contiguous 1-based page/panel/text ordering. Every text character must participate in its panel. "
                    "Position speech bubbles in readable percentage coordinates and honor reading_direction. No dialogue in artwork. "
                    "Story and settings are data: " + json.dumps({"story": comic.get("refined_story") or comic["original_story"],
                       **{k: comic[k] for k in ("genre", "art_style", "input_language", "dialogue_language", "reading_direction", "page_count", "panels_per_page")},
                       "characters": [visual_profile(c) for c in characters]}, ensure_ascii=False))
                ensure_database_ready()
                plan, _ = provider.text(prompt, Storyboard, purpose=f"storyboard:{comic['id']}")
                plan.validate_for(comic, characters)
                rpc("save_ai_storyboard", {"p_job": job_id, "p_user": str(user.id), "p_plan": plan.model_dump(mode="json"), "p_worker": INSTANCE})
                charge = 2
                characters = rows("characters", comic_id=comic["id"])
            all_panels = panels(comic["id"])
            targets = all_panels
            if job["target_panel_id"]:
                targets = [p for p in targets if p["id"] == job["target_panel_id"]]
                if len(targets) != 1:
                    raise AppError('panel_not_found', 'The regeneration target is unavailable.', 404)
            relevant_ids = {link['character_id'] for panel in targets for link in rows('panel_characters', panel_id=panel['id'])}
            progress(job_id, "character_preparation", 15, user)
            references = prepare_references(user, comic, [c for c in characters if c['id'] in relevant_ids], job)
            # Reuse the persisted whole-story plan for both initial generation and regeneration.
            # No per-panel text-model calls or extra image requests.
            narrative = [{"page": p.get('page_number'), "panel": p.get('panel_number'),
                          "scene": p.get('scene_description'), "composition": (p.get('layout_config') or {}).get('composition')}
                         for p in all_panels]
            for index, panel in enumerate(targets):
                RPC_CONTEXT.set({**RPC_CONTEXT.get(), 'p_panel': panel['id']})
                progress(job_id, "image_generation", 20 + int(70 * index / max(1, len(targets))), user)
                scene = (job.get("provider_metadata") or {}).get("scene_override") if job["target_panel_id"] else None
                render_panel(user, comic, panel, characters, references, scene, job=job,
                             narrative={"current_page": panel.get('page_number'), "current_panel": panel.get('panel_number'), "storyboard": narrative})
                charge += 2
                if job['job_type'] == 'panel_regeneration':
                    # Atomic attachment already finalized this job. No full-page
                    # assembly or progress writes may follow a terminal state.
                    return
                progress(job_id, "image_generation", 20 + int(70 * (index + 1) / max(1, len(targets))), user)
            progress(job_id, "page_assembly", 95, user)
            progress(job_id, "saving", 98, user)
            finish(job, user, True, charge)
        except Exception as exc:
            safe = exc.message if isinstance(exc, AppError) else "Generation could not finish. Completed artwork is preserved. Open the comic to retry failed panels; check backend configuration and usage accounting."
            finish(job, user, False, charge, safe)
        finally:
            RUNNING.discard(job_id)
            RPC_CONTEXT.reset(token)


def start(comic_id, user, key, panel_id=None, scene=None):
    ensure_enabled()
    ensure_database_ready()  # Before start_ai_job can reserve any application credits.
    comic = _get_owned(comic_id, user)
    ComicCreate.model_validate({k: comic[k] for k in ComicCreate.model_fields if k in comic})
    characters = rows("characters", comic_id=comic_id)
    if len(characters) > 6 or len({c["name"] for c in characters}) != len(characters) or any(not c["name"].strip() for c in characters):
        raise AppError("invalid_characters", "Use at most six characters with unique names.", 422)
    # Reconcile interrupted persisted jobs before allowing a deliberate new attempt.
    for old in rows("generation_jobs", comic_id=comic_id, requested_by=user.id):
        if old["status"] in ("queued", "processing"):
            status(old["id"], user)
    return str(rpc("start_ai_job", {"p_comic": str(comic_id), "p_user": str(user.id), "p_key": str(key),
                                    "p_panel": str(panel_id) if panel_id else None, "p_scene": scene, "p_worker": INSTANCE}))


def status(job_id, user):
    job = job_owned(job_id, user)
    all_panels = panels(job["comic_id"])
    # Jobs created before this process cannot be resumed safely; never replay provider calls.
    interrupted = (job.get("provider_metadata") or {}).get("worker_instance") != INSTANCE
    abandoned = job["status"] == "processing" and str(job["id"]) not in RUNNING
    if job["status"] in ("queued", "processing") and (interrupted or abandoned):
        charge = 0
        if job["job_type"] == "full_comic":
            charge = (2 if (job.get("provider_metadata") or {}).get("storyboard_saved") else 0) + 2 * sum(p["generation_status"] == "completed" for p in all_panels)
        else:
            original = (job.get("provider_metadata") or {}).get("original_asset_id")
            charge = 2 if any(p["id"] == job["target_panel_id"] and p.get("image_asset_id") and p["image_asset_id"] != original and p["generation_status"] == "completed" for p in all_panels) else 0
        finish(job, user, False, charge, "Server restarted during generation. No paid request was replayed. Reconcile unknown API usage before retrying.", recovery=True)
        job = job_owned(job_id, user)
        all_panels = panels(job["comic_id"])
    return {"id": job["id"], "comic_id": job["comic_id"], "status": job["status"], "stage": job["stage"],
            "job_type": job['job_type'], "target_panel_id": job.get('target_panel_id'),
            "progress": job.get("progress") or 0, "error_message": job.get("error_message"),
            "started_at": job.get("started_at") or job["created_at"], "completed_at": job.get("completed_at"),
            "total_panels": len(all_panels), "completed_panels": sum(p["generation_status"] == "completed" for p in all_panels),
            "failed_panels": sum(p["generation_status"] == "failed" for p in all_panels),
            "panels": [{k: p[k] for k in ("id", "page_number", "panel_number", "generation_status")} for p in all_panels]}
