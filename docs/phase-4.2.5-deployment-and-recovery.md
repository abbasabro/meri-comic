# Phase 4.2.5: deployment and existing artwork recovery

> **Historical maintenance record.** Phase 4 is now accepted and the existing Supabase
> deployment is configured. Supervisor execution follows the [root README](../README.md).
> Do not run the historical migrations or exact-job recovery SQL below for evaluation.

## Root cause and scope

Test C passed. Test D's paid panel image succeeded and was uploaded, but `public.complete_ai_panel_regeneration` was absent (`pg_proc` returned zero rows). The correct local [Phase 4.2.4 migration](../backend/migrations/20261128_panel_regeneration_finalization.sql) was not deployed. The backend keyword arguments match it; there is no demonstrated signature defect. Dispatch before checking the deployed finalization contract was the implementation mistake. Reload correctly retrieved the previous persisted pointer; it could not attach an orphaned output.

Other deployed RPCs/signatures/grants have **not** been queried by the assistant. Earlier live full-comic success establishes prior operation, not today's complete contract. The new readiness gate verifies all six together. No original-schema recreation or duplicate finalization migration is needed.

## Manual deployment order

1. Stop/drain every backend worker; do not interrupt an active provider request. Keep generation disabled during deployment. Retain normal backups and all artwork/usage ledgers.
2. The original Phase 4.1 migration is already deployed. **Do not rerun it.** Review and execute the complete [20261128_panel_regeneration_finalization.sql](../backend/migrations/20261128_panel_regeneration_finalization.sql) transaction once in the intended Supabase project's SQL Editor as database administrator.
3. Review and execute [20261128_ai_generation_readiness.sql](../backend/migrations/20261128_ai_generation_readiness.sql). It adds only a catalog-reading, service-role-only capability RPC. It returns no owner content and needs no owner parameter. Existing content-writing RPCs retain explicit owner/comic/job checks.
4. Both migrations include `NOTIFY pgrst, 'reload schema'` before commit. If necessary, execute `NOTIFY pgrst, 'reload schema';` separately after commit. Wait for the asynchronous reload, then rerun verification; do not bypass readiness while the cache reloads.
5. Deploy updated backend code and run the non-billable command below. If it fails, inspect the safe operation/reason log, actual SQL signatures/grants and API cache. Never try a paid generation to test deployment.
6. Separately review the exact-job recovery procedure below. It is **not** part of migration installation. The earlier the private original incident reconciliation script targets another historical job and is not this recovery.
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

## Historical recovery design (documentation only)

This incident is closed; its original account/content/job/asset identifiers, operator details and
account-specific balances are retained privately. Earlier Git commits retain owner-authorized
test evidence by explicit owner decision; history has not been rewritten. The public
[comment-only recovery example](../backend/maintenance-examples/existing-artwork-recovery.sql.example)
uses synthetic identifiers and is not executable SQL or a deployment migration.

The design locks comic, job, target panel, owned asset/object and account; checks failure/credit
state, pointer ownership, absence of conflicting work, PNG dimensions/MIME/path/timestamp metadata,
provenance, prior settlement and unchanged content. It preserves existing artwork, dialogue,
transactions and historical failed state. Ambiguous provenance must never be repaired by guessing.
A one-time administrator recovery is not a general free-regeneration or billing policy.

The separate [comment-only reconciliation example](../backend/maintenance-examples/job-reconciliation.sql.example)
illustrates a status-only audit correction after verified attachment and settlement. Both examples
are excluded from reusable migrations. Do not uncomment or execute them. Supervisor setup requires
no SQL; current deployment and acceptance are described in the [root guide](../README.md).

## Normal finalization and frontend

The reused coordinator locks comic then job, validates owner/worker/target/asset, calls `save_ai_panel` and `finish_ai_job` inside one transaction, then checks completed/100 state, association, output metadata and the three exact settlement rows (-2,+2,-2). A failure rolls back pointer and settlement together. Repeating the same completed call validates postconditions without charging again; conflicting asset or worker fails. The backend returns immediately after atomic panel finalization, without full-comic assembly or a second settlement. Failure cleanup preserves the previous completed artwork and settles from attached outputs, not a trusted in-memory charge.

Existing frontend behavior already hydrates the persisted panel/new signed URL before returning success or reporting failure. The editor replaces only the selected panel in shared project state, which also drives thumbnails; overlays come from persisted text. Reload Saved Panel uses content/signed-URL reads. The handler clears processing in `finally`; polling has a finite limit. Refresh hydrates current persisted data. These paths were inspected; no editor redesign was required.

## Historical acceptance boundaries

Normal acceptance verifies persisted target artwork, preserved unrelated text/assets, terminal job
status and exactly-once application settlement. Original incident-specific checks are kept privately;
do not repeat historical repair actions. Phase 4 is accepted for the current FYP scope. No migration
or recovery SQL is needed for supervisor execution. See the root guide for authorized evaluation.

## Local verification and limits

Results: **98 focused backend tests passed**, one existing Starlette/httpx warning; **64 frontend tests passed**; TypeScript (`npm.cmd run lint`) and production build passed. Existing Vite native-config and bundle-size warnings remain. Backend command: `python -m pytest -q tests/test_ai_readiness.py tests/test_panel_regeneration_finalization.py tests/test_production_ai.py tests/test_content.py tests/test_credits.py tests/test_comics.py tests/test_publishing.py`.

Changed files: [ai_readiness.py](../backend/app/services/ai_readiness.py), [generation.py](../backend/app/services/generation.py), [readiness migration](../backend/migrations/20261128_ai_generation_readiness.sql), [non-executable recovery explanation](../backend/maintenance-examples/existing-artwork-recovery.sql.example), [readiness tests](../backend/tests/test_ai_readiness.py), [finalization tests](../backend/tests/test_panel_regeneration_finalization.py), [production tests](../backend/tests/test_production_ai.py), [hydration tests](../frontend/src/services/comicHydration.test.ts), this runbook, [production setup](production-ai-setup.md), private acceptance evidence. The existing finalization migration was reviewed and reused without modification.

Mocked tests cover readiness contracts/API visibility/permission flags, pre-reservation rejection, worker settlement, terminal replay, atomic orchestration success/failure, safe logs and frontend success/failure hydration. Recovery guards and SQL settlement/idempotency are inspected statically. No PostgreSQL test environment was available; no SQL transaction, catalog/OpenAPI compatibility or concurrent live integration success is claimed. Manual deployment and read-only readiness execution remain necessary. Zero paid/provider calls, zero live Supabase requests/migrations/recovery updates, no model/pricing or $30 authorization changes.
