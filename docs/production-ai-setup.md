# Phase 4.1 — run the actual AI comic workflow

> **Current Phase 4.2.5 deployment override:** Test D confirmed the deployed database lacks `complete_ai_panel_regeneration`. Follow [Phase 4.2.5 deployment, read-only verification and recovery](phase-4.2.5-deployment-and-recovery.md) before any further paid job. Reuse the existing Phase 4.2.4 finalization migration, then install the new readiness migration; do not rerun Phase 4.1. The updated backend fails closed before credit reservation and provider dispatch unless catalog contracts, service-role permissions and PostgREST visibility verify. The separate exact-job artwork recovery requires owner provenance confirmation and manual execution; it retains balance 92 and preserves the historical failed job. No live steps were performed by the assistant.

Implementation is connected; live OpenAI requests and live Supabase migration validation have **not** been performed by the assistant. No paid evaluation sequence is required. Account access, billing, image organization verification, migration application and manual UI validation remain owner actions.

## 1. Apply the incremental migration

Review [20261127_ai_generation.sql](../backend/migrations/20261127_ai_generation.sql). In the intended Supabase project, open SQL Editor, paste that file and execute it once. Do **not** run the initial schema or the already-applied duplication migration again.

The final **Phase 4.1.1** revision adds five service-role-only RPC functions over existing tables. Apply this whole file as one transaction, including its final grants and commit; do not apply an earlier copied revision:

- `start_ai_job`: locks the comic and credit account; checks ownership, idempotency and active jobs; reserves application credits; creates one job.
- `save_ai_storyboard`: locks comic then job, rechecks ownership/worker and active `full_comic` status, rejects duplicate character names and invalid page/panel order, preserves existing profiles and refuses to replace artwork or replay a saved storyboard.
- `advance_ai_job`: guards worker claim/progress against terminal jobs and stale worker instances.
- `save_ai_panel`: atomically attaches owned artwork and records the output in job metadata. Terminal/stale jobs cannot replace panel pointers or run cleanup writes.
- `finish_ai_job`: locks comic then job, is terminal-idempotent, and computes credit usage from this job's persisted storyboard and attached output assets. The legacy `p_charge` argument is not authoritative. Application account adjustment, reservation release, final usage and terminal state are one transaction. A comic becomes completed only with exact configured pages, distinct contiguous page/panel numbers, every independent panel count and completed owned artwork.

RPC signatures used by this backend:

```text
start_ai_job(uuid,uuid,text,uuid,text,text)
save_ai_storyboard(uuid,uuid,jsonb,text)
advance_ai_job(uuid,uuid,text,generation_stage,integer,boolean)
save_ai_panel(uuid,uuid,text,uuid,text,uuid,text)
finish_ai_job(uuid,uuid,boolean,integer,text,text,boolean)
```

All use `security definer` with an explicit search path and explicit ownership checks. EXECUTE is revoked from PUBLIC, anon and authenticated; only service_role receives application execution grants. Database owners/admins retain their normal administrative privileges. No earlier version has been applied according to the project baseline; if that changes, stop and reconcile existing overloaded signatures before deploying this revision.

After the SQL Editor reports a successful commit, optionally verify installed signatures and effective grants with this **read-only** query (not executed by the assistant):

```sql
select p.proname, pg_get_function_identity_arguments(p.oid) as arguments,
       has_function_privilege('anon',p.oid,'execute') as anon_execute,
       has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,
       has_function_privilege('service_role',p.oid,'execute') as service_role_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in
  ('start_ai_job','save_ai_storyboard','advance_ai_job','save_ai_panel','finish_ai_job');
```

Expect exactly the five signatures listed above, `false` for anon/authenticated and `true` for service_role. Extra old overloads or unexpected grants must be resolved before enabling generation.

**Published panel regeneration:** previous visibility and `published_at` remain unchanged. While replacement is pending, the previous completed artwork remains public/readable and comic status remains completed, satisfying the public-comic constraint. Failure keeps that image and returns unconsumed credits. If the final comic is genuinely incomplete or its configured shape is wrong, settlement marks it failed/private rather than publishing incomplete content. Full generation remains private while incomplete.

No tables, policies, triggers or enums are recreated. Existing enum names and foreign keys must match the repository schema reference. The SQL has not been executed against the live database. Do not enable generation until these functions are installed successfully. Retain a normal database backup before manual deployment.

The review checked column/enum names and uniqueness requirements against [the repository schema reference](supabase-schema-reference.md) and the production service, not a fresh live catalog export. In the SQL Editor, confirm existing `comics`, `generation_jobs`, character/content/media and credit tables match that reference, particularly unique `(requested_by,idempotency_key)`, credit-transaction `idempotency_key`, `(comic_id,page_number)` and `(page_id,panel_number)`. The transaction must finish successfully before starting the backend. No local PostgreSQL executable is available for an offline engine check; mocked Python tests do not prove SQL execution.

## 2. Configure the backend manually

Use [backend/.env.example](../backend/.env.example) as a reference; preserve the existing real `.env` and Supabase configuration. Set these **backend-only** entries locally:

```dotenv
OPENAI_API_KEY=<configure securely on your machine>
OPENAI_TEXT_MODEL=gpt-6-luna
OPENAI_IMAGE_MODEL=gpt-image-2.6-sunburst
OPENAI_IMAGE_SIZE=1024x1024
OPENAI_IMAGE_QUALITY=low
AI_GENERATION_ENABLED=true
AI_MAX_OUTPUT_TOKENS=16000
AI_REQUEST_TIMEOUT_SECONDS=180
AI_DEVELOPMENT_BUDGET_USD=5
```

The default is disabled. No key is copied from `MERI_EVAL_OPENAI_API_KEY`. The same authorized API project key may be manually configured for production development if appropriate; never paste it into chat, Git, logs or frontend configuration. Settings load the backend `.env` by an absolute path. Restart the backend after changing configuration. AI-disabled or missing-key requests fail safely; ordinary draft saving does not require an AI key.

Existing frontend configuration still needs its Supabase publishable/anon key and `VITE_API_BASE_URL=http://127.0.0.1:8000`. Never put the OpenAI or service-role key in a `VITE_*` variable.

Exact existing non-AI configuration needed (retain real values privately):

```dotenv
# backend/.env
SUPABASE_URL=<existing project URL>
SUPABASE_SERVICE_ROLE_KEY=<existing backend-only key>
APP_ENV=development
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
SUPABASE_JWT_AUDIENCE=authenticated
JWT_LEEWAY_SECONDS=30
# SUPABASE_JWKS_URL and SUPABASE_JWT_ISSUER derive from SUPABASE_URL unless explicitly configured.
# SUPABASE_JWT_SECRET is only for an existing legacy HS256 project; do not change signing setup.

# frontend/.env.local (or the existing Vite development environment)
VITE_SUPABASE_URL=<same project URL>
VITE_SUPABASE_ANON_KEY=<existing publishable/anon key>
VITE_API_BASE_URL=http://127.0.0.1:8000
```

Phase 4.1.1 local checks: the backend Supabase variables and production API key are present (values never printed), selected models/settings match, **AI_GENERATION_ENABLED is currently false**, both CORS origins are allowed, frontend Supabase variables are present and its API targets local port 8000. Presence does not confirm credential validity, account/model access or billing. Set only the AI enable flag manually after successful migration/account checks, and restart the backend.

**Storage prerequisite:** confirm the existing `comic-assets` bucket is private in Supabase Storage. Its allowed MIME types must include `image/png`, and its file-size limit must accommodate the generated PNGs (backend accepts up to 12 MiB; UI reference previews up to 4 MiB). The backend service-role account must be able to upload, download and create signed URLs; do not make the bucket public or weaken RLS. Bucket existence/settings were not queried live during this readiness check.

## 3. Start the application (PowerShell)

No additional dependency installation is required in the current checkout: required packages import and `pip check` passes. PNG integrity validation uses Python standard-library `struct`/`zlib`; **Pillow is not required**. Frontend dependencies are already present. Only on a different machine with missing environments, use the existing requirements/lockfile (do not overwrite an existing environment file):

```powershell
cd D:\FYP\Meri_Comic\backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
# Optional, only for running tests:
.\venv\Scripts\python.exe -m pip install -r requirements-dev.txt
cd D:\FYP\Meri_Comic\frontend
npm.cmd ci
```

From the repository directory, backend terminal:

```powershell
cd D:\FYP\Meri_Comic\backend
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

Frontend terminal:

```powershell
cd D:\FYP\Meri_Comic\frontend
npm.cmd run dev
```

Use exactly **one backend worker**, one host and a persistent `backend/runtime/` directory. Avoid `--reload` while generating and do not start a second backend against the same project. FastAPI background tasks return the job ID promptly, then generate images sequentially. This is suitable for the FYP environment, not a durable distributed queue. A process restart interrupts work; the next status read or generation attempt identifies the previous worker instance, marks the job failed, preserves completed assets and settles credits. Database guards reject late progress/panel/storyboard writes and repeated settlement; recovery does not replay paid calls. Do not run evaluation runners concurrently: production reads their existing ledger commitments but the older evaluation runners do not read the production ledger.

## 4. Manual UI acceptance (paid only when you click)

1. Confirm account model access, image organization verification and API billing readiness. Log in with an existing Supabase user.
2. Open Create Comic, enter a synthetic story, click **Refine My Story**. Review/edit the result, Accept or Restore Original. Original input remains separate.
3. Set **1 page, 2 panels**, one character and low-quality defaults for the first demonstration. Select independent dialogue language and reading direction. A supplied reference must be a noninterlaced 8-bit PNG (UI limit 4 MiB; backend limit 12 MiB, dimensions at most 2048). It is uploaded when the draft is saved.
4. Use **Save Draft** to verify persistence without any generation call, or **Generate Comic** to save and start one backend job. Backend reserves 6 application credits for 1 page/2 panels (1 story + 1 character preparation + 2 per panel). Development API dollars are separate.
5. Observe actual stage/panel progress. Completed jobs open the existing editor. Failed jobs show a safe message and allow opening the partial comic. Leaving the progress screen does not cancel an in-flight provider request.
6. Navigate pages, review real artwork and separate speech/caption overlays. Edit dialogue, wait for saved status, refresh and reopen through My Comics. Confirm changes persisted.
7. Regenerate one selected panel. Existing image and text remain available until replacement succeeds. Failure keeps the previous artwork and refunds unused application credits. Pending/failed panels can be generated individually from the editor without repeating successful panels.
8. Refresh/sign out/sign in and reopen the comic. Reopening a processing comic returns to its persisted job. Signed image URLs are refreshed when comics reload; a long-open editor may need refresh after URL expiry.
9. After the small comic succeeds, manually try 2 pages with different counts, for example `[2,3]`. Do not run the six-case or five-image evaluation sequence.

If storyboard generation fails before any artwork exists, reopening the draft permits a deliberate full-generation attempt. A failed/complete idempotency key is cleared for a later explicit attempt. There are no automatic provider retries. Refinement suggestions must be accepted explicitly before draft persistence.

## 5. Development dollar accounting and failures

- Current cumulative development authorization: **USD 5** ($5 demonstrations and $20 future usage are reserved), including prior evaluation commitments. Not a provider-enforced cap and not a target to spend. Phase 4.3.1 inspected an effective local value of 30: the owner must lower the real environment value to 5 and restart; the assistant changed defaults/examples only. Owner November 24–30 analytics reported $0.20, 13,878 tokens and $5 November limit ($4.80 reported development remainder); this is separate from local usage accounting and current-month provider settings. No autonomous paid calls.
- Production ledger: ignored local `backend/runtime/ai-usage.sqlite3`; evaluation ledger: existing ignored `backend/evaluation/results/cost-ledger.jsonl`. Preserve both across restarts. Do not erase accounting to restore headroom.
- Each dispatch reserves an estimate atomically. A request with insufficient remaining headroom is rejected before network dispatch. Returned usage is reconciled, including on failed responses when present. Missing/invalid billing fields are unknown, never free; an unknown/reserved call blocks subsequent dispatch.
- Standard rates retained from the [provider specification](ai-provider-integration-spec.md): text $0.10/M input, $0.01/M cached input and $0.50/M output; image-model text input $5/M, image input $8/M and output $30/M. Only the selected models/settings have approved costing.
- Text estimates use serialized request bytes plus overhead and bounded output tokens; this is an estimate, not an exact token counter. No input-token preflight endpoint is called; its billing remains undocumented.
- Image estimates: $0.02469 output plus prompt input estimate plus $0.50 per supplied character reference. The initial reference generation has no image-input charge. Reference costs vary; actual usage can exceed an estimate. Subsequent dispatch stops if reconciled spend exhausts the authorization.
- One reference plus two reference-guided panels initially reserves approximately $1.08 plus prompt and text planning/refinement estimates, then reconciles usage after every response. This is not an experiment result or guaranteed upper bound.
- Ledger stores usage, model, purpose, timestamps, reservation, usage-derived cost, provider request ID and outcome, not stories, images, keys or authorization headers. Usage-derived cost is not an invoice-confirmed amount.

Inspect local accounting without provider requests:

```powershell
cd backend
.\venv\Scripts\python.exe -m app.services.ai_budget
```

For an unknown call, first confirm in the provider dashboard that processing has ended and determine its billed cost. Only then resolve that exact ledger entry manually (replace placeholders; do not guess zero):

```powershell
.\venv\Scripts\python.exe -m app.services.ai_budget --resolve-request <ledger-request-id> --confirmed-cost-usd <verified-cost> --confirm-billing-reviewed
```

Then explicitly retry through the UI if desired. A successful response can still have unknown usage and block the next request. Interrupted jobs require status read to settle application credits; if database settlement itself failed, repair the database connection and restart/reopen before further attempts. No automatic reconciliation of invoices is claimed.

## 6. Production endpoints

All require an authenticated session and explicit ownership checks.

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/v1/ai/refine-story` | Refine dynamic input without overwriting original |
| POST | `/api/v1/comics/{comic_id}/generate` | Start one full-comic job with UUID idempotency key |
| GET | `/api/v1/generation-jobs/{job_id}` | Actual persisted progress and interruption recovery |
| GET | `/api/v1/comics/{comic_id}/generation-jobs` | Discover jobs after refresh/login |
| POST | `/api/v1/panels/{panel_id}/regenerate` | Generate only one panel, preserving text and previous image until success |
| POST | `/api/v1/characters/{character_id}/reference-image` | Validate and privately persist uploaded PNG |
| GET | `/api/v1/assets/{asset_id}/signed-url` | Authorized expiring URL; accepts an asset ID, not a path |

Existing comic/content APIs still handle drafts and editable text. Active generation prevents normal comic/content mutations. Images stay private in `comic-assets`; base64 is decoded and never stored in PostgreSQL.

## 7. Local automated checks (no provider calls)

```powershell
cd backend
.\venv\Scripts\python.exe -m pytest -q
# Focused suite:
.\venv\Scripts\python.exe -m pytest -q tests/test_production_ai.py
```

```powershell
cd frontend
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

Tests use mocked provider responses and temporary budget ledgers. The SQL RPCs still require manual verification against the real Supabase project; automated mocks do not prove live migration correctness, provider access, image quality or identity consistency.

Implementation verification on 2026-11-27: backend **139 passed, 3 dependency warnings**; focused production suite **23 passed**; frontend **35 passed**; TypeScript and production build passed. Tracked whitespace and new-file whitespace/UTF-8 checks passed. Existing Vite configuration/bundle-size warnings remain.

Known scope limits: no durable external queue, safe cancellation of paid requests, automatic retry, paid evaluation phase, payment gateway, PDF export or guarantee of character consistency. The explicitly labeled character-design suggestion remains a local preset; it is not the real reference-image generation pipeline. Production readiness is not claimed.


## Phase 4.2.2: authentication failures and local ledger recovery

The owner reports the migration successfully applied; do not apply it again solely because earlier sections describe the original setup. Live generation has not yet been demonstrated.

Production accounting is global across application users. A request holds an OS file lock during dispatch; another process/thread receives `ai_request_active`. A crash releases that lock automatically, but the durable reservation remains unknown billing, never free. `ai_usage_unresolved` means a previous reservation needs review, not that someone is still generating. `ai_budget_exceeded` means insufficient remaining development dollars. `ai_provider_authentication` means backend OpenAI authentication failed; it is unrelated to the user's Supabase login.

A received HTTP 401 from the fixed OpenAI API endpoint is recorded as authentication rejected, cost zero, with its request ID and HTTP status. It releases the reservation without retry. Other HTTP errors, timeouts, interrupted dispatches and successful responses without valid billable usage remain conservative; no blanket zero-cost HTTP-error rule exists. See [official error documentation](https://developers.openai.com/api/docs/guides/error-codes). This authentication classification is not a promise about every provider error's billing.

On 2026-11-27 the sole legacy reservation was `ac99d23c-ae79-4d2b-86ec-06d67bbbd424`, provider ID `req_1ce046f63163484e92e5ec79785a805c`, created `2026-11-27T18:16:34.884871+00:00`, estimate $0.0033212, outcome unknown. The old format did not record HTTP status, so the reported 401 cannot be independently established from this row. It was NOT automatically zeroed. Its secure local backup is in ignored `backend/runtime/ai-usage.before-4.2.2-20261127T183227Z.sqlite3`; preserve it privately. Accounting events are append-only records in the same SQLite ledger, alongside the request summaries.

Stop the backend with Ctrl+C. Confirm this exact request was the rejected authentication request and incurred no generation charge, using your local request log/provider account or support as necessary. ONLY after confirming zero cost, run:

```powershell
cd D:\FYP\Meri_Comic\backend
.\venv\Scripts\python.exe -m app.services.ai_budget --resolve-request ac99d23c-ae79-4d2b-86ec-06d67bbbd424 --confirmed-cost-usd 0 --confirm-billing-reviewed
```

If its billed amount is different, supply that verified amount instead; if still unknown, do not resolve it. The command refuses an active dispatch, creates a consistent local backup, preserves the old summary in an appended reconciliation event, and makes repeated identical resolution harmless. Do not delete the ledger or increase the $5 development allocation without owner authorization.

The inspected process environment contains an OPENAI_API_KEY different from the backend environment-file key. Pydantic process variables override the file. To deliberately use the key already configured privately in backend/.env, clear only the current shell's override (this neither prints nor edits any key) before restarting. An already-running server must be stopped first. If an IDE launches the server, also fix its inherited environment or start it from this shell.

```powershell
Remove-Item Env:OPENAI_API_KEY -ErrorAction SilentlyContinue
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

No key value was copied or changed. No provider request was sent to verify authentication. After reviewed reconciliation and restart, manually retry Refine My Story once. Future 401 failures will no longer poison the ledger. Inspect the safe error before another manual attempt; never automatically repeat an ambiguous paid request.
