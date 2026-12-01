# Phase 4.3.4: readiness diagnostics and missing-panel recovery

Implementation and offline validation complete. The owner later accepted Phase 4 after successful missing-panel recovery; the earlier partial-test state is historical. No new migration is required. Do not run historical recovery/reconciliation SQL or modify old jobs/transactions.

## Diagnosis

Confirmed code defects:

- Readiness previously caught every exception, discarded the underlying code, and presented missing-migration instructions. A network error and an absent function produced the same `capability_rpc_unavailable` reason.
- Content hydration converted persisted `pending` to `queued`, regardless of active job ownership. The editor therefore suggested active work after the full job had failed.
- Successful editor regeneration replaced only the target panel in memory; the comic's newly completed status was not reloaded. Progress observation also required *every* panel to be complete after an individual recovery, even when other missing panels legitimately remained.

The exact original Test G RPC exception cannot be recovered from the supplied error. No live logs/catalog were inspected here. A temporary connection/timeout, cache problem, permission error or contract problem remains possible. Passing readiness, successful Test F, three persisted Test G panels and a later successful regeneration do not prove a missing migration or a specific transient cause.

## Readiness behavior

Checks remain before credit reservation, after worker claim, and before every billable storyboard/reference/panel dispatch. There is **no successful-result cache**. The cached Supabase connection client is not a readiness-result cache. Refinement remains independent of database finalization. Provider dispatch, dollar reservation/unknown-cost blocking, ownership, fencing and settlement contracts are retained.

| Evidence | Diagnostic category | Read-only retry |
|---|---|---|
| PostgreSQL `42883`, absent catalog entry | missing_function | No |
| Wrong catalog signature, overload, `PGRST203` / `42P13` | incompatible_signature | No |
| `PGRST202` | rpc_not_exposed_or_signature; absent function/wrong arguments/stale cache remain ambiguous | No |
| `42501`, auth status 401/403, auth codes | permission_denied | No |
| Capability `safe=false` | catalog_permissions_or_security; aggregated grant/security/search-path check | No |
| Catalog passes but OpenAPI arguments/path/types disagree | schema_cache_mismatch | No |
| Invalid capability JSON/shape/version | malformed_capability_response / capability_version_mismatch | No |
| HTTP transport/connectivity, SQL class 08, temporary unavailable codes, HTTP 429/502/503 | connectivity_unavailable | Yes |
| HTTP timeouts/504, SQL `57014`, pool timeout `PGRST003` | timeout | Yes |
| Other failures | database_operation_failed | No |

Only read-only capability/OpenAPI verification retries: at most three attempts with 0.25 and 0.5 second waits. Capability client and OpenAPI reads each use a ten-second HTTP timeout. This is a bounded attempt policy, not an overall wall-clock deadline; HTTP phase timeouts can accumulate. Mutating RPCs and billable provider calls are not retried by this change. Exhausted readiness fails closed and follows normal terminal settlement.

Backend logs retain allowlisted error code, HTTP status when exposed, operation, reason/category, attempt/retry, UUID job/panel and internal stage. Full error bodies, URLs, headers and credentials are excluded. SDK structured PostgREST errors do not always expose HTTP status; it remains null rather than guessed. Existing ordinary mutation diagnostics use the same classifier and retain known constraint diagnostics. User messages no longer prescribe applying migrations without confirming absence.

## Partial generation and recovery

Existing SQL remains authoritative: comic-before-job locks, worker token checks, idempotent terminal settlement, generated-asset-derived charges and exact expected artwork/page shape checks are retained. Failed full generation marks only in-flight processing panels failed. Completed panels/assets/text are preserved; untouched pending panels remain pending. Missing artwork keeps the parent failed/private. Recovery after process interruption uses the existing fenced failure settlement, with no paid replay. There is no automatic full-job resume.

The editor now displays pending artwork as **Artwork not generated** and failed attempts as **Artwork generation failed**. Its inspector offers **Generate Missing Panel (2 Cr)** or **Retry Panel (2 Cr)** and the existing explicit two-credit confirmation. Both use atomic panel regeneration, accepting a null original asset and retaining scene/composition, character links/references, dialogue, narration and reading direction. Completed artwork remains deliberate ordinary regeneration.

Progress status now includes job type/target, so a single-panel recovery queues only its own target. Unrelated missing panels do not appear queued. The progress screen displays cost, updates the observed job ID and reports recovery errors inline. Successful recovery can open an incomplete parent after verifying the target's saved artwork; it does not claim all pages complete. A full-comic job still requires full hydration.

Ref guards and a shared per-comic service lock prevent duplicate concurrent browser submissions. A stale missing-panel action rehydrates already completed artwork without a new POST or charge. Existing database active-job/idempotency locks protect overlapping jobs across clients; a second independent request may receive a conflict rather than start another overlapping job. After uncertain status, reload saved artwork/status; do not repeatedly click generation.

On success the editor reloads the whole persisted project with signed artwork URLs, reflecting final completion immediately. During generation, content mutation and publication controls are disabled. Publication also checks exact expected artwork in the client; the existing authoritative backend guard remains. Page navigator shows incomplete pages. My Comics already uses persisted parent status and reloads when leaving the editor; no dashboard redesign was needed. A defensive display normalization hides stale processing after terminal parent state without rewriting database history.

## Owner acceptance and safe verification

The earlier interrupted Urdu test comic was completed through successful individual-panel recovery.
Phase 4 is accepted for the current FYP scope. Exact comic/panel/job/asset identifiers, private title,
account balance and query results are retained privately; original authorized test evidence remains
in earlier Git commits. Do not repeat its historical recovery or rewrite failed-job history.

For future separately authorized acceptance, use a disposable owner-controlled fixture. Verify
readiness before deliberate generation; record target artwork, preserved unrelated panels/text,
terminal atomic job completion and exactly-once settlement. Do not treat a completed single-panel
job as proof of complete parent artwork. No paid test is initiated by these instructions.
Supervisor setup uses the existing Supabase project and does not require SQL or migration execution.

## Files in this phase

Created:
- [Shared DB diagnostics](../backend/app/services/database_diagnostics.py)
- [Partial recovery regressions](../backend/tests/test_partial_comic_recovery.py), [offline HTTP fixture](../backend/tests/conftest.py)
- [Frontend generation state helpers](../frontend/src/services/generationState.ts), [recovery rendering/state tests](../frontend/src/services/partialRecovery.test.tsx)
- This runbook and [Phase 4.3.4 record](../memory/phases/4.3.4-readiness-partial-comic-recovery.md).

Modified:
- [Readiness](../backend/app/services/ai_readiness.py), [Supabase boundary](../backend/app/db/supabase.py), [orchestration/status](../backend/app/services/generation.py)
- [Readiness tests](../backend/tests/test_ai_readiness.py), [isolated auth profile fixture](../backend/tests/test_auth.py)
- [Comic service](../frontend/src/services/comicService.ts), [generation API](../frontend/src/services/generationApi.ts), [read-only watcher](../frontend/src/services/watchGeneration.ts), [types](../frontend/src/types/comic.ts)
- [Editor](../frontend/src/components/editor/ComicEditorView.tsx), [shared artwork](../frontend/src/components/editor/ComicPageArtwork.tsx), [inspector](../frontend/src/components/editor/PanelInspector.tsx), [progress](../frontend/src/components/generation/GenerationProgressView.tsx), [badges](../frontend/src/components/common/Badge.tsx)
- [Hydration/recovery tests](../frontend/src/services/comicHydration.test.ts), [API status tests](../frontend/src/services/generationApi.test.ts), [watcher tests](../frontend/src/services/watchGeneration.test.ts)
- Memory INDEX, PROJECT_STATE, NEXT_STEPS, DECISIONS, LESSONS_LEARNED and API_BUDGET.

Pre-existing Phase 4.3.1 changes were preserved. They are not newly implemented or attributed to 4.3.4. No deployed migration was edited.

## Checks and limits

- Backend: ` .\venv\Scripts\python.exe -m pytest tests -q` from backend: **277 passed**. Final suite forbids real httpx/urllib HTTP and uses mock providers/DB and temporary ledgers. An inherited auth profile read fell through to the real client in the first run; it is now explicitly mocked and blocked by the suite fixture. No mutation path or paid request was involved.
- Frontend: `npm.cmd test`: **91 passed**, 13 files. `npm.cmd run lint` (TypeScript), `npm.cmd run build` and `git diff --check` passed.
- Coverage: transient read-only failure after three saved panels (recovered/exhausted), permanent contracts and no paid dispatch, safe diagnostics, partial artwork preservation/charge, pending/failed null-original atomic recovery, duplicate/stale recovery prevention, Urdu/RTL, final completion, terminal refresh, target ownership and existing atomic replacement behavior.
- SQL validation is static plus controlled fixture models, **not local PostgreSQL transaction/concurrency proof**. No local psql was available. Existing owner evidence confirms deployed atomic happy paths; this phase still needs owner recovery acceptance. React tests cover service/observer behavior and server-rendered UI, not browser click/pixel geometry.
- Existing Starlette/httpx and Vite native-config/large-bundle warnings remain. Single host/worker with in-process tasks, unknown provider billing after interruption and schema changes racing a preflight remain existing limits. No new durable queue or generation architecture.

Assistant actions: **zero paid/OpenAI requests, zero real comic generation, zero live database modifications, zero credit/historical-job corrections, zero existing Storage deletions, zero budget increases**. Effective budget remains 5; actual provider dollars for Tests F/G were not supplied. Application credits are separate. No Phase 5 implementation.

Deferred Phase 5 backlog: full multi-page reading preview; Urdu narration/dialogue readability; panel-number labels obscuring artwork; consistent page sizing/zoom; improved overall reading experience.
