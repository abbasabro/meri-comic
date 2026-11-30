# Phase 4.2.5: deployment and existing artwork recovery

## Root cause and scope

Test C passed. Test D's paid panel image succeeded and was uploaded, but `public.complete_ai_panel_regeneration` was absent (`pg_proc` returned zero rows). The correct local [Phase 4.2.4 migration](../backend/migrations/20261128_panel_regeneration_finalization.sql) was not deployed. The backend keyword arguments match it; there is no demonstrated signature defect. Dispatch before checking the deployed finalization contract was the implementation mistake. Reload correctly retrieved the previous persisted pointer; it could not attach an orphaned output.

Other deployed RPCs/signatures/grants have **not** been queried by the assistant. Earlier live full-comic success establishes prior operation, not today's complete contract. The new readiness gate verifies all six together. No original-schema recreation or duplicate finalization migration is needed.

## Manual deployment order

1. Stop/drain every backend worker; do not interrupt an active provider request. Keep generation disabled during deployment. Retain normal backups and all artwork/usage ledgers.
2. The original Phase 4.1 migration is already deployed. **Do not rerun it.** Review and execute the complete [20261128_panel_regeneration_finalization.sql](../backend/migrations/20261128_panel_regeneration_finalization.sql) transaction once in the intended Supabase project's SQL Editor as database administrator.
3. Review and execute [20261128_ai_generation_readiness.sql](../backend/migrations/20261128_ai_generation_readiness.sql). It adds only a catalog-reading, service-role-only capability RPC. It returns no owner content and needs no owner parameter. Existing content-writing RPCs retain explicit owner/comic/job checks.
4. Both migrations include `NOTIFY pgrst, 'reload schema'` before commit. If necessary, execute `NOTIFY pgrst, 'reload schema';` separately after commit. Wait for the asynchronous reload, then rerun verification; do not bypass readiness while the cache reloads.
5. Deploy updated backend code and run the non-billable command below. If it fails, inspect the safe operation/reason log, actual SQL signatures/grants and API cache. Never try a paid generation to test deployment.
6. Separately review the exact-job recovery procedure below. It is **not** part of migration installation. The earlier `reconcile_690224bb_panel_regeneration.sql` targets another historical job and is not this recovery.
7. Restart exactly one backend worker and the frontend. Reopen existing content and perform read-only acceptance. Future paid acceptance requires a separate owner-initiated request; this phase authorizes none.

## Exact contracts and backend mapping

`complete_ai_panel_regeneration(p_job uuid, p_user uuid, p_worker text, p_panel uuid, p_asset uuid, p_scene text DEFAULT NULL) RETURNS void`.

| RPC argument | Backend value |
|---|---|
| p_job | persisted generation job ID |
| p_user | authenticated owner ID as string |
| p_worker | current process INSTANCE token |
| p_panel | selected persisted panel ID |
| p_asset | newly registered media asset UUID |
| p_scene | scene override or null |

All six are sent by name. Only `p_scene` has a default. Other required contracts (names/types/defaults are also checked in [ai_readiness.py](../backend/app/services/ai_readiness.py)):

| Function | Types in argument order | Return | Trailing defaults |
|---|---|---|---|
| start_ai_job | uuid,uuid,text,uuid,text,text | uuid | NULL::uuid,NULL::text,NULL::text |
| save_ai_storyboard | uuid,uuid,jsonb,text | void | NULL::text |
| advance_ai_job | uuid,uuid,text,generation_stage,integer,boolean | boolean | false |
| save_ai_panel | uuid,uuid,text,uuid,text,uuid,text | void | NULL::uuid,NULL::text |
| finish_ai_job | uuid,uuid,boolean,integer,text,text,boolean | void | NULL::text,NULL::text,false |

## Read-only SQL verification

Run after deployment. Expect seven rows total, exactly one per name; no NULL signature. Each is SECURITY DEFINER, search path `public, pg_temp`, service_role executable, anon/authenticated not executable. Defaults/return types must match the tables above; capability has no arguments/defaults and returns jsonb. Extra overloads fail readiness and require targeted review, not blind drops.

```sql
with required(name) as (values ('start_ai_job'),('save_ai_storyboard'),
 ('advance_ai_job'),('save_ai_panel'),('finish_ai_job'),
 ('complete_ai_panel_regeneration'),('ai_generation_capabilities'))
select r.name, p.oid::regprocedure as signature, p.proargnames,
 pg_get_function_arguments(p.oid) as arguments_with_defaults,
 pg_get_function_result(p.oid) as result, p.prosecdef, p.proconfig,
 has_function_privilege('service_role',p.oid,'execute') as service_execute,
 has_function_privilege('anon',p.oid,'execute') as anon_execute,
 has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,
 exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
   where a.grantee=0 and a.privilege_type='EXECUTE') as public_execute
from required r left join (pg_proc p join pg_namespace n on n.oid=p.pronamespace)
 on p.proname=r.name and n.nspname='public'
order by r.name;

-- Read-only catalog report. Does not prove PostgREST cache visibility alone.
select public.ai_generation_capabilities();
```

Expect version 1, six function entries, each a one-element array with `safe: true`. The capability checker rejects missing/extra overloads, argument names/order/types, defaults, return types, unsafe search paths or effective execution grants. Runtime ownership checks are reviewed in migration source; catalog introspection does not prove arbitrary function body semantics. Only reviewed migrations should be installed.

## Non-billable backend verification

From the backend directory with the normal private service-role configuration:

```powershell
.\venv\Scripts\python.exe -m app.services.ai_readiness
```

This calls only `ai_generation_capabilities` via the production `db.rpc` client and GET `/rest/v1/` OpenAPI on the same project/public schema with the same service-role credentials. It verifies actual API-visible argument properties/types/required fields alongside catalog types, defaults and permissions. Expect `AI database contracts ready; no provider request or credit reservation performed.` No OpenAI key/use is required for this command. No credentials or response bodies are printed. If service-role OpenAPI introspection is disabled/unavailable, generation deliberately stays blocked until the required read-only introspection is available.

Checks have no success cache: before `start_ai_job` reserves credits, at worker execution, and immediately before each paid storyboard/reference/panel call. A readiness error returns actionable HTTP 503 `ai_database_not_ready`; existing reads remain available. Story refinement has no database finalization dependency and is outside this gate; uploaded references are non-provider operations. References generated inside comic jobs are covered.

If deployment changes after reservation, worker failure uses existing guarded `finish_ai_job` to release unused credits. Terminal replay is idempotent. If the database/settlement RPC itself is unavailable, immediate settlement is impossible: preserve the job/reservation, restore database service and use persisted status/interruption recovery; do not regenerate or manually erase transactions. A preflight cannot prevent DDL changes racing after verification: drain workers for every migration. No readiness failure automatically retries a paid request.

## Separate manual artwork recovery

Review [recover_6da64c5b_existing_artwork.sql](../backend/migrations/recover_6da64c5b_existing_artwork.sql). **The assistant has not executed it.** With workers stopped, inspect the stored replacement PNG and relevant job/provider logs. The metadata has no generated_assets link; timestamps alone cannot establish provenance. The script therefore defaults to refusing execution. The owner must set `owner_confirmation` to the exact phrase shown, identify the accountable operator and supply a meaningful evidence note. If provenance remains uncertain, leave it unexecuted. Never paste secrets into audit notes.

The transaction locks comic, job, target panel, asset/object and account; checks exact IDs, failed/20/zero-credit job, original pointer, no active or newer comic job, correct PNG dimensions/size/path/Storage object/owner, asset timestamps within the job, unattached replacement, preserved previous file, balance 92 and precisely the reservation -2/refund +2 rows. Missing Storage metadata or time-window evidence aborts; investigate read-only instead of weakening guards. All application writers must remain stopped. It changes only Panel 2's image pointer and adds `phase_4_2_5_manual_artwork_recovery` to the failed job's existing metadata. That existing metadata safely supplies the narrow audit destination; no new audit schema is required. It is an administrator-controlled audit record, not an immutable compliance log.

Existing dialogue, narration, positions, scene and associations remain untouched. Panel 1 and other content remain untouched. Previous and replacement files remain. Historical failure/status/error/completed timestamp/actual credits and generated_assets remain unchanged (normal updated_at triggers may advance). A repeat raises `already_recovered_no_changes` before any write. No settlement function is invoked and no credit row/balance is changed. This is an explicit one-time development exception for an already-paid provider output, **not normal application billing policy**.

Capture these read-only results before and after recovery:

```sql
select cp.*, pg.page_number from public.comic_panels cp
join public.comic_pages pg on pg.id=cp.page_id
where pg.comic_id='e2ee869d-44ad-4b7c-a1a3-18b0755cbd5c' order by pg.page_number,cp.panel_number;
select t.* from public.panel_text_elements t join public.comic_panels cp on cp.id=t.panel_id
join public.comic_pages pg on pg.id=cp.page_id
where pg.comic_id='e2ee869d-44ad-4b7c-a1a3-18b0755cbd5c';
select * from public.panel_characters where panel_id='bad9d0f5-5874-4531-aaaf-d1c138a224ab';
select id,status,stage,progress,estimated_credits,actual_credits,error_message,completed_at,provider_metadata
from public.generation_jobs where id='6da64c5b-4a04-4ad8-a6e2-de398c5b9adb';
select transaction_type,amount,idempotency_key from public.credit_transactions
where generation_job_id='6da64c5b-4a04-4ad8-a6e2-de398c5b9adb';
select balance from public.credit_accounts where user_id='73c7e9d9-52ef-4e02-aeff-3adad80c3238';
select a.id,a.owner_id,a.comic_id,a.storage_path,a.created_at,o.metadata from public.media_assets a
left join storage.objects o on o.bucket_id=a.bucket_name and o.name=a.storage_path
where a.id in ('20741348-b6a2-4bd3-b548-d039699e3c77','c61b1249-2526-4e83-958c-a7bfbe23baed');
```

Expected after recovery: Panel 2 completed with asset `c61b1249-2526-4e83-958c-a7bfbe23baed`; Panel 1 unchanged; failed job still failed/failed/20, estimated 2, actual 0, original error preserved, no generated_assets entry added; audit present. Exactly two original transactions (-2,+2), no usage, balance **92**. Previous artwork remains registered and in Storage.

## Normal finalization and frontend

The reused coordinator locks comic then job, validates owner/worker/target/asset, calls `save_ai_panel` and `finish_ai_job` inside one transaction, then checks completed/100 state, association, output metadata and the three exact settlement rows (-2,+2,-2). A failure rolls back pointer and settlement together. Repeating the same completed call validates postconditions without charging again; conflicting asset or worker fails. The backend returns immediately after atomic panel finalization, without full-comic assembly or a second settlement. Failure cleanup preserves the previous completed artwork and settles from attached outputs, not a trusted in-memory charge.

Existing frontend behavior already hydrates the persisted panel/new signed URL before returning success or reporting failure. The editor replaces only the selected panel in shared project state, which also drives thumbnails; overlays come from persisted text. Reload Saved Panel uses content/signed-URL reads. The handler clears processing in `finally`; polling has a finite limit. Refresh hydrates current persisted data. These paths were inspected; no editor redesign was required.

## Exact manual acceptance checklist

- [ ] Workers drained; no paid call or live generation used for deployment verification.
- [ ] Apply finalization migration, then readiness migration; both commit successfully.
- [ ] Refresh API cache; SQL reports exactly seven expected signatures and safe grants/search paths.
- [ ] Non-billable readiness command passes through the configured production API.
- [ ] Before recovery, save read-only panel/text/association/job/credit/object evidence above.
- [ ] Owner confirms exact output provenance, sets operator/evidence fields, and manually runs only the new recovery script.
- [ ] Verify all expected post-recovery values above, unchanged overlays/Panel 1 and both retained files.
- [ ] Optional repeat in SQL Editor rejects with `already_recovered_no_changes`; no transaction writes commit.
- [ ] Restart one worker/frontend; Reload Saved Panel shows replacement; canvas and thumbnail agree.
- [ ] Refresh/reopen from My Comics; replacement and text/positions persist; balance remains 92; no generation POST occurs during reload.
- [ ] Historical failed job remains honestly failed, with the manual audit record.
- [ ] Future separately authorized paid acceptance: successful regeneration gives completed/100, new canvas/thumbnail, unchanged overlays and exactly one net -2 settlement. This is **not performed or authorized by this phase**.
- [ ] Stop at Phase 4.2.5; do not proceed to Phase 4.3.

## Local verification and limits

Results: **98 focused backend tests passed**, one existing Starlette/httpx warning; **64 frontend tests passed**; TypeScript (`npm.cmd run lint`) and production build passed. Existing Vite native-config and bundle-size warnings remain. Backend command: `python -m pytest -q tests/test_ai_readiness.py tests/test_panel_regeneration_finalization.py tests/test_production_ai.py tests/test_content.py tests/test_credits.py tests/test_comics.py tests/test_publishing.py`.

Changed files: [ai_readiness.py](../backend/app/services/ai_readiness.py), [generation.py](../backend/app/services/generation.py), [readiness migration](../backend/migrations/20261128_ai_generation_readiness.sql), [manual recovery](../backend/migrations/recover_6da64c5b_existing_artwork.sql), [readiness tests](../backend/tests/test_ai_readiness.py), [finalization tests](../backend/tests/test_panel_regeneration_finalization.py), [production tests](../backend/tests/test_production_ai.py), [hydration tests](../frontend/src/services/comicHydration.test.ts), this runbook, [production setup](production-ai-setup.md), [phase memory](../memory/phases/4.2.5-rpc-readiness-artwork-recovery.md) and memory index/state/next steps/decisions/lessons/budget. The existing finalization migration was reviewed and reused without modification.

Mocked tests cover readiness contracts/API visibility/permission flags, pre-reservation rejection, worker settlement, terminal replay, atomic orchestration success/failure, safe logs and frontend success/failure hydration. Recovery guards and SQL settlement/idempotency are inspected statically. No PostgreSQL test environment was available; no SQL transaction, catalog/OpenAPI compatibility or concurrent live integration success is claimed. Manual deployment and read-only readiness execution remain necessary. Zero paid/provider calls, zero live Supabase requests/migrations/recovery updates, no model/pricing or $30 authorization changes.
