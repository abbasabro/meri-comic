# Phase 4.2.4 - panel regeneration finalization

> Historical maintenance explanation. Existing deployment is configured; supervisor execution
> follows the [root README](../README.md) and requires no migrations or incident repair.

## Findings and limits

The owner confirms Test A passed (real generation, preview/full-screen, credits and persisted text/positions). The reviewed regeneration job produced and attached valid Panel 2 artwork, settled two application credits and displayed correctly after browser refresh. No image recovery is necessary.

The repository's old post-attachment sequence was image_generation/90 -> advance_ai_job(page_assembly,95) -> finish_ai_job(success=true). The reported failed/90 row with the generic database-operation error is consistent with rejection at the assembly progress RPC before its 95% write committed. The exact SQL statement/constraint/error code cannot be established: the old code discarded the database diagnostics, and live RPC definitions/constraints were not inspected. Do not claim a specific constraint name or that storage/image generation failed. Safe operation/code/stage/job/panel logging now captures future failures without raw error bodies, prompts, secrets or URLs. Missing-function codes receive migration guidance; unrelated DB failures do not.

The new service removes full-page assembly from regeneration. A new service-role-only RPC wraps the existing save_ai_panel and finish_ai_job in one database transaction, checking job/worker/target, owned registered PNG/object, terminal status/100%, completed timestamp, metadata, parent state and exactly-once two-credit settlement. An error rolls attachment and settlement back together; the prior image stays attached. A registered new image may remain unattached after rollback; no automatic deletion or paid retry is performed. Full-comic flow and original settlement calculations remain unchanged. An incomplete parent comic may remain failed/private while a successful individual panel job completes; a complete parent retains its existing visibility.

Frontend failed-job handling previously threw BEFORE hydration, leaving the old canvas visible. It now rehydrates saved state, obtains the replacement signed URL and updates only the target panel while retaining the failed job notification. Successful-job balance-read failures no longer falsely classify artwork as failed. Inline errors and a read-only saved-panel reload replace generation alerts. The loading flag is cleared in finally. No read error submits another generation.

## Manual deployment (no API requests required)

1. Stop the backend worker. Preserve normal database backups. Review [the incremental migration](../backend/migrations/20261128_panel_regeneration_finalization.sql).
2. In the intended Supabase project's SQL Editor, run that complete file once (begin through commit). Do NOT rerun [the already-applied original migration](../backend/migrations/20261127_ai_generation.sql). This installs one RPC, grants service_role only and reloads the PostgREST schema cache. It does not reconcile old jobs or alter tables/data.
3. Verify installed privileges using this read-only query:

```sql
select p.proname, pg_get_function_identity_arguments(p.oid) as arguments,
  has_function_privilege('anon',p.oid,'execute') as anon_execute,
  has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,
  has_function_privilege('service_role',p.oid,'execute') as service_role_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname='complete_ai_panel_regeneration';
```

Expect one signature `p_job uuid, p_user uuid, p_worker text, p_panel uuid, p_asset uuid, p_scene text`, false/false/true. Database administrators retain administrative rights. Apply before any future explicitly initiated regeneration; no automatic readiness probe sends a paid request.

If diagnosing the original DB rejection further, collect only these read-only definitions/constraints (do not paste secrets or image URLs):

```sql
select pg_get_functiondef('public.advance_ai_job(uuid,uuid,text,public.generation_stage,integer,boolean)'::regprocedure);
select conrelid::regclass as relation, conname, pg_get_constraintdef(oid)
from pg_constraint where conrelid in ('public.generation_jobs'::regclass,'public.comics'::regclass);
```

## Historical reconciliation design (not deployment)

The original exact-job repair is preserved privately, outside reusable migrations. A
[comment-only synthetic example](../backend/maintenance-examples/job-reconciliation.sql.example)
retains the technical invariants: exact ownership/association, completed page shape, original
asset/object, PNG metadata, absence of conflicting jobs and verified exactly-once settlement.
It illustrates a status/audit-only correction, with no extra provider request, balance mutation,
asset replacement or settlement replay. Every line is commented; do not execute or uncomment it.
Original account-specific balances are not public acceptance targets. Historical test evidence
remains in earlier commits by owner authorization; forward sanitization does not remove history.

## Restart and manual acceptance

```powershell
cd C:\Projects\Meri_Comic\backend
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

In a separate terminal:

```powershell
cd C:\Projects\Meri_Comic\frontend
npm.cmd run dev
```

Open an owner-authorized test comic from My Comics. Confirm saved Panel 2 replacement, unchanged Panel 1, dialogue/narration/positions and backend credit balance. This existing-comic check requires no generation. The existing failed job must remain honestly reported until the guarded reconciliation is performed.

Only when the owner deliberately authorizes a FUTURE paid UI regeneration, verify immediate canvas/thumbnail replacement, completed/100% job, unchanged other panel/text, loading cleanup and a single two-credit settlement. Do not regenerate the current image simply to repair the old job. If a diagnostic appears, use Reload saved panel; do not repeatedly click Regenerate.

## Verification limits

Automated tests use mocked provider/RPC contracts and static SQL safety assertions; they do not execute these functions on PostgreSQL/Supabase. No SQL engine is bundled/installed for this task. Live migration/reconciliation and future end-to-end regeneration remain owner actions. No paid requests, uploads, database writes or ledger resets were performed. Development authorization remains $30.
