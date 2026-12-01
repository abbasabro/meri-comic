# Meri Comic — AI-Powered Comic Generation Platform

Meri Comic helps students, writers and other storytellers turn a story into an illustrated,
editable comic without drawing every panel manually. Its workflow combines story refinement,
character configuration, a structured storyboard, sequential AI artwork generation and an
editor for dialogue and narration. English, Roman Urdu and Urdu script are supported, with
left-to-right (LTR) and right-to-left (RTL) page layouts.

## Current development status

This submission represents the **accepted Phase 4 FYP milestone**, with Phase 4.4 deployment
and supervisor handover preparation. Phase 5.0 application audit and planning are complete.
**Phase 5.1 and subsequent improvements are pending owner approval and have not started.**
This is an academic evaluation build; full production readiness is not claimed.

Phase 4 acceptance includes owner-tested Roman Urdu generation and an Urdu comic completed
through individual panel recovery after an interrupted initial generation. This is not a
claim of uninterrupted Urdu generation or independent maximum-scale verification.

## Implemented features

- Supabase registration, sign-in, session handling and password recovery; authenticated,
  owner-authorized access to private comic data and artwork.
- Story input and optional real AI refinement; English, Roman Urdu and Urdu-script input/dialogue.
- Character profiles and participating character references; art styles and genres.
- Multi-page generation with independently configured panel counts and LTR/RTL layouts.
- Structured storyboarding, sequential artwork, persisted progress, interrupted-job detection,
  failed/missing-panel recovery and individual panel regeneration with atomic finalization.
- Comic drafts, saved comic management, comic editing, dialogue/narration overlays and persistence.
- Transactional application-credit reservation, release and usage settlement; separate local
  provider-dollar accounting and readiness/budget checks.
- Publication controls, Explore and public reading routes exist, with artwork delivery and
  reader limitations described below. Publication is not a guarantee of a complete public view.

The character-design suggestion is a local preset. Subscription plans/checkout are demonstration
surfaces, not real payments. PDF export is deferred. Some profile fields and demo/reset controls
are incomplete; see known limitations. These are not deployment changes.

## Technology stack

| Area | Current implementation |
| --- | --- |
| Frontend | React 19, TypeScript 7, Vite 8, Tailwind CSS 4, React Hook Form, Zod, Motion, Lucide |
| Backend | Python 3.14, FastAPI, Pydantic Settings, Uvicorn, httpx |
| Database | Existing externally hosted Supabase PostgreSQL, application RPCs and RLS |
| Authentication | Supabase Auth; backend JWT signature/issuer/audience/expiry verification via JWKS, optional configured legacy HS256 |
| Artwork | Existing private Supabase Storage bucket; authorized expiring signed URLs |
| AI | Existing OpenAI configuration, structured text planning/refinement and image generation through backend HTTP integration |
| Local accounting | SQLite production usage ledger plus historical JSONL evaluation commitments |
| Deployment | Docker Compose v2, official Node/Python images, Nginx static frontend |

Dependency versions remain in the existing lockfile and pinned Python requirements; none were
upgraded for this handover. Node **24 LTS** and Python **3.14** match the locally verified runtime
families (24.14.0 / 3.14.1). Use current patches within these families. The installed Vite/Vitest
dependencies require modern Node; do not use Node 18. The owner has now verified successful
Linux container installation, including Python 3.14, Pydantic 2.14.2 and Pydantic Core 2.50.2.

## System architecture

```mermaid
flowchart LR
  B[User browser]
  subgraph Local[Local computer — Docker OR manual execution]
    F[Frontend localhost:3000\nNginx in Docker / Vite manually]
    A[FastAPI localhost:8000\nExactly one Uvicorn worker]
    L[(Host backend/runtime\nSQLite accounting)]
    E[Host evaluation/results\nHistorical commitments]
  end
  subgraph External[Existing external services — Internet required]
    S[Supabase Cloud\nAuth / PostgreSQL RPCs / private Storage]
    O[Authorized OpenAI API]
  end
  B --> F
  B -->|API URL from public Vite configuration| A
  B -->|Authentication / authorized signed artwork| S
  A --> S
  A -->|Only owner-enabled, deliberate AI actions| O
  A --> L
  A --> E
```

There are only two Compose services. There is no local PostgreSQL or Supabase service.
The frontend is static: the **browser** sends API calls to `http://localhost:8000` (or the
owner's supplied `http://127.0.0.1:8000`). Docker's internal service name `backend` must not
appear in a browser API URL. Nginx handles SPA fallback; it is not an API proxy. The application
already uses absolute API URLs, so both execution methods use the same public configuration.

## Project directory structure

```text
Meri_Comic/
├── README.md                       # This complete execution and evaluation guide
├── compose.yaml                    # Two services, localhost ports, persistent host mounts
├── scripts/package_supervisor.py   # Source-only ZIP creation and inspection
├── frontend/
│   ├── Dockerfile / .dockerignore / nginx.conf
│   ├── .env.example                # Public configuration template
│   ├── .env                        # Owner supplies privately; excluded from source ZIP
│   ├── package.json / package-lock.json / vite.config.ts
│   └── src/                        # React application and Vitest tests
├── backend/
│   ├── Dockerfile / .dockerignore / docker-start.py
│   ├── .env.example / .env          # Template / private owner-supplied configuration
│   ├── requirements.txt / requirements-dev.txt
│   ├── app/ / tests/               # FastAPI source and offline tests
│   ├── migrations/                 # Retained history; do NOT execute for evaluation
│   ├── runtime/ai-usage.sqlite3     # Private accounting handover; excluded from ZIP
│   └── evaluation/results/         # Historical commitments; excluded from ZIP
├── docs/                           # Specialized maintenance and audit documentation
└── memory/                         # Internal working records; excluded from source ZIP
```

## Prerequisites

**Docker option:** Docker Desktop with Linux containers (Windows/macOS), or Docker Engine on
Linux; Docker Compose **2.30+** (raw environment-file support and build secrets); Internet
access for images, dependencies and cloud services; owner-supplied environment files and
accounting handover. Start Docker Desktop and wait until its engine is running.

**Manual option:** Node.js 24 LTS with npm, Python 3.14 with pip/venv, Internet access, and the
same owner-supplied files/accounting handover. Docker is not required. On Linux, install your
distribution's venv support if `python3.14 -m venv` reports it missing.

Neither option requires a Supabase or OpenAI account, new project, API subscription or database
installation. Choose **one** execution method; do not run Docker and manual servers together.

## Environment files

**The required environment configuration files will be provided separately by the project owner.
These files connect the application to the existing configured Supabase project and authorized
OpenAI API services. No additional database setup or API account creation is required for
supervisor evaluation.**

Place the files exactly here, relative to the extracted project root:

| File supplied privately | Destination | Used by |
| --- | --- | --- |
| Frontend public configuration | `frontend/.env` | Vite manual server and Docker build secret |
| Backend sensitive configuration | `backend/.env` | Manual backend settings and Compose runtime `env_file` |

The **same two files** work for both methods. No root environment file is required. Templates
are reference documentation, not working credentials. Do not overwrite existing owner files
with templates. Frontend configuration is public once compiled. Backend service-role, OpenAI
and legacy JWT secrets must never appear there or in `VITE_*` variables.

Verify filenames without displaying contents, from the root:

```powershell
# Windows PowerShell; enable File Explorer > View > File name extensions as well
Test-Path frontend/.env
Test-Path backend/.env
Get-ChildItem -Force frontend/.env*, backend/.env* | Select-Object Name
```

```bash
# Linux/macOS
test -f frontend/.env && test -f backend/.env && echo "Both files present"
```

Windows files must be named `.env`, not `.env.txt`. Avoid additional Vite files such as
`.env.local`/`.env.production` that override these settings. Existing process environment
variables also override file values; start from a clean terminal if configuration differs.
Never print complete environment files or expanded Compose configuration into shared logs.
Use `docker compose config --quiet`, not unrestricted `docker compose config`.

### Environment variable reference

These are actual supported settings. Owner-supplied values take precedence over examples.

| File | Variable | Safe example/default and purpose |
| --- | --- | --- |
| frontend | `VITE_SUPABASE_URL` | `https://YOUR_PROJECT_ID.supabase.co`, existing project |
| frontend | `VITE_SUPABASE_ANON_KEY` | `YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY`, public browser key |
| frontend | `VITE_API_BASE_URL` | `http://localhost:8000`, no `/api/v1` suffix |
| backend | `SUPABASE_URL` | Same existing HTTPS project URL |
| backend | `SUPABASE_SERVICE_ROLE_KEY` | `YOUR_PRIVATE_SERVICE_ROLE_KEY`, backend only |
| backend | `SUPABASE_JWKS_URL` | Existing project `/auth/v1/.well-known/jwks.json`; derives from issuer if omitted |
| backend | `SUPABASE_JWT_ISSUER` | Existing project `/auth/v1`; derives from project URL if omitted |
| backend | `SUPABASE_JWT_AUDIENCE` | `authenticated` |
| backend | `SUPABASE_JWT_SECRET` | Optional private legacy HS256 secret only if the existing project uses it |
| backend | `JWT_LEEWAY_SECONDS` | `30`, bounded 0–60 seconds |
| backend | `APP_ENV` | `development` for this localhost HTTP evaluation; production mode requires HTTPS origins |
| backend | `CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000`, explicit origins |
| backend | `OPENAI_API_KEY` | Private owner-authorized key; needed for enabled AI operations |
| backend | `OPENAI_TEXT_MODEL` | `gpt-6-luna`, preserve approved configuration/costing |
| backend | `OPENAI_IMAGE_MODEL` | `gpt-image-2.6-sunburst`, preserve approved configuration/costing |
| backend | `OPENAI_IMAGE_SIZE` | `1024x1024` |
| backend | `OPENAI_IMAGE_QUALITY` | `low` |
| backend | `AI_GENERATION_ENABLED` | `false` in example; owner controls real capability |
| backend | `AI_MAX_OUTPUT_TOKENS` | `16000`, allowed 4000–32000 |
| backend | `AI_REQUEST_TIMEOUT_SECONDS` | `180`, allowed 30–600 |
| backend | `AI_DEVELOPMENT_BUDGET_USD` | `5`, cumulative allocation, not a fresh allowance per installation |
| backend | `MERI_EVAL_OPENAI_API_KEY` | Optional historical evaluation-only key, not used as production fallback; unnecessary for supervisor execution |

Ledger locations are **fixed in code**, not environment variables. Production accounting uses
`backend/runtime/ai-usage.sqlite3`; prior evaluation commitments use
`backend/evaluation/results/cost-ledger.jsonl` when it exists. See the mandatory handover below.
Do not invent a ledger-path environment override.

Vite embeds public variables at **build time**. Changes require rebuilding the frontend image.
Build secrets do not invalidate Docker's cache automatically; use the no-cache rebuild command
below after any frontend environment change. Manual Vite needs a restart. Backend environment
changes require container **recreation** or manual backend restart, not a frontend rebuild.
Compose raw mode passes backend file values literally: supplied files should use simple
unquoted `KEY=value` lines, no `export`, shell interpolation or inline comments. This format
also works with the existing manual settings loader.

## Mandatory accounting-state handover and execution exclusivity

The dollar ledger is local, global across users of that backend, and **cannot coordinate budgets
across independent computers or copied ledgers**. The planned $30 allocation is $5 cumulative
development, $5 reserved demonstrations and $20 future use. These are allocations, not
provider-enforced caps. Application credits are separate from actual provider expenditure.
This preparation does not authorize spending any reserve or raising the configured budget.

Before an AI-enabled evaluation the owner must:

1. Arrange exclusive use: finish active work and stop every backend/evaluation runner using
   this authorized deployment. Do not interrupt an in-flight paid request just to package.
2. Privately back up and transfer the authoritative production SQLite ledger, including all
   requests, accounting events and unresolved reservations. With all processes stopped, use a
   consistent SQLite backup (Python's `sqlite3.Connection.backup`) rather than a partial hot file
   copy. If a raw cold copy is used, preserve any SQLite `-wal`/`-shm`/`-journal` sidecars together;
   never discard them. Keep the original securely. Never copy the OS lock as an active lock.
3. Place the verified database at `backend/runtime/ai-usage.sqlite3` on the receiving computer.
   Transfer the existing evaluation `cost-ledger.jsonl` to `backend/evaluation/results/` if it
   exists. If it does not exist, the owner must explicitly confirm that absence against the
   source instance; do not fabricate an empty history. Transfer no other evaluation outputs,
   private artwork or logs. Accounting metadata itself must travel privately, separately from ZIP.
4. Compare transferred files with the stopped authoritative source using SHA256 and keep a
   secure handover record. Before enabling generation, inspect accounting offline from `backend`
   with the activated environment: `python -m app.services.ai_budget`. In Docker use
   `docker compose run --rm --no-deps backend python -m app.services.ai_budget` **only after the
   existing ledger has been installed**. The command prints accounting metadata; keep it private.
   It creates a ledger if absent, so do not use it to initialize a replacement or bypass history.
5. Keep `AI_DEVELOPMENT_BUDGET_USD=5` unless the owner separately authorizes a different allocation.
   Unknown/reserved billing remains blocked pending owner review of verified provider billing.
   Do not delete rows, guess zero cost or reset the ledger. Review provider expenditure/headroom
   privately; historical dashboard observations are not current available balance.
6. Return the updated authoritative ledger/evaluation state before handing execution back to
   the owner. Never merge divergent copies by guessing. Do not resume the stale original copy.

For non-AI evaluation the owner may supply disabled AI configuration and explicitly approve
empty runtime directories without accounting transfer; this is **not** continuation of paid
accounting. The Docker entrypoint refuses AI-enabled startup if the production ledger is absent.
Manual Uvicorn has no equivalent guard: the evaluator must complete the same preflight before
starting an AI-enabled backend. Never enable AI later without installing authoritative state.

Both modes use the **same host directories**. Compose uses bind mounts with automatic directory
creation disabled, preventing unnoticed replacement by a new anonymous volume. Prepare the
directories only after arranging the handover (or explicit disabled-AI evaluation):

```powershell
New-Item -ItemType Directory -Force backend/runtime, backend/evaluation/results | Out-Null
```

```bash
mkdir -p backend/runtime backend/evaluation/results
# Native Linux Docker only: grant the container UID access to runtime state.
# Run after placing the private files; this changes local ownership, not ledger content.
sudo chown -R 10001:10001 backend/runtime
sudo chmod -R u+rwX,go-rwx backend/runtime
```

Docker Desktop normally handles host file sharing. On native Linux, the manual user's access
must also be retained (owner-managed ACL/group or restore ownership to `$(id -u):$(id -g)`
when switching back, with both servers stopped). The evaluation directory must be readable
by UID 10001 and is mounted read-only. Never use `chmod 777` or delete state to fix permissions.
Do not remove runtime directories, prune private state or move between machines while running.

## Option 1 — Run with Docker

1. Extract the source ZIP (or use your existing checkout) into a local directory. Open a
   terminal in the extracted **Meri_Comic** directory containing `compose.yaml`.
2. Place both privately supplied environment files and complete the accounting handover above.
3. Start Docker Desktop in Linux-container mode, or ensure Docker Engine is running.
4. From the root run:

```bash
docker version
docker compose version
docker compose config --quiet
docker compose up --build -d
docker compose ps
docker compose logs -f
```

The first image download, dependency installation and build may take several minutes depending
on Internet speed and cache availability. Earlier Docker Hub/package-index installation failures
resolved through successful retries without changing Python, Pydantic or other dependencies.
A temporary connectivity/index-access issue is the likely explanation; its precise original
cause was not confirmed. Those failures do not establish dependency incompatibility.

Compose checks configuration without displaying secrets. The frontend build mounts its supplied
file as a BuildKit secret; it is excluded from the ordinary build context and image layers.
Only its public Vite values enter the compiled JavaScript. Backend configuration is runtime-only.
The backend runs as UID/GID 10001 with exactly one worker and no reload. Frontend startup waits
for backend health. Health checks read existing Supabase data; they do not generate or write.
No automatic restart policy is enabled; restarting never deliberately replays a paid job.

Open:

- Application: <http://localhost:3000>
- Backend: <http://localhost:8000>
- API documentation: <http://localhost:8000/docs>
- Health: <http://localhost:8000/health> — expect `{"status":"healthy","database":"connected"}`.

Ports bind only to host loopback by default. Use `localhost:3000` consistently for the existing
Supabase redirect configuration. Ctrl+C exits log-following without stopping containers.

```bash
# Stop and remove containers/network; accounting bind mounts remain on disk
docker compose down
# Start again (after confirming no other backend is running)
docker compose up -d
# Rebuild source changes
docker compose up --build -d
# After frontend environment changes: secret contents do not invalidate build cache
docker compose build --no-cache frontend
docker compose up -d --force-recreate frontend
# After backend environment changes (restart alone does not update env_file)
docker compose up -d --force-recreate backend
docker compose ps
```

Finish active generation before stopping/recreating services. Bind mounts preserve production
usage and evaluation commitments across container recreation. Do not delete these host files
or replace them with empty directories. `docker compose down -v` is unnecessary; never treat
volume removal or directory deletion as a budget reset. These containers are local evaluation
services; exposing them on the Internet requires a separate HTTPS/security deployment plan.

## Option 2 — Run manually without Docker

Complete environment placement and accounting preflight first. Stop Docker containers if they
were previously used. Use **two terminals**, both initially opened at the extracted project root.
Install dependencies once; retain the lockfile and pinned requirements. Do not copy someone
else's Windows virtual environment or `node_modules` to a new OS.

### Windows PowerShell

Backend terminal:

```powershell
Set-Location 'C:\Projects\Meri_Comic' # Replace with your actual extracted project directory
python --version                 # Must be Python 3.14.x
python -m venv backend/venv
./backend/venv/Scripts/Activate.ps1
Set-Location backend
python -m pip install -r requirements.txt
# Verify existing private accounting state if AI is enabled, as described above
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

If activation is blocked by PowerShell policy, do not change machine policy. From the root use
`./backend/venv/Scripts/python.exe -m pip install -r backend/requirements.txt`, then
`./backend/venv/Scripts/python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --workers 1`.
The absolute backend environment-file resolution supports this fallback.

Frontend terminal:

```powershell
Set-Location 'C:\Projects\Meri_Comic' # Replace with the same extracted root
node --version                  # Node 24.x
Set-Location frontend
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --strictPort
```

`npm.cmd` avoids PowerShell script execution-policy issues without changing OS settings.

### Linux/macOS

Backend terminal:

```bash
cd /your/extracted/Meri_Comic
python3.14 --version
python3.14 -m venv backend/venv
source backend/venv/bin/activate
cd backend
python -m pip install -r requirements.txt
# Verify existing private accounting state if AI is enabled, as described above
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

Frontend terminal:

```bash
cd /your/extracted/Meri_Comic/frontend
node --version                  # Node 24.x
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

Open <http://localhost:3000>, backend docs <http://localhost:8000/docs>, and health
<http://localhost:8000/health>. On PowerShell check health with
`Invoke-RestMethod http://localhost:8000/health`; on Linux/macOS use
`curl -fsS http://localhost:8000/health`. Inspect `status`: HTTP 200 alone does not establish
database health. Stop both terminals with Ctrl+C after active work finishes. Use `deactivate`
to leave the virtual environment. Restart using the two final server commands; dependency
installation is unnecessary unless manifests change. Do not add `--reload` or more workers
for normal supervisor evaluation. Vite supports direct navigation/refresh fallback manually;
Nginx supplies the equivalent in Docker.

## Existing Supabase and OpenAI services

Supabase is externally hosted and requires Internet connectivity. The database schema, RPCs,
authentication triggers, RLS and private Storage are already configured. **No database setup,
migration execution, new buckets or policy changes are required for evaluation.** Existing
authentication and access controls remain active. Create an application account or use an
authorized application test account supplied privately by the owner. Application sign-in
credentials are separate from backend service credentials. Email confirmation/recovery follow
the existing project's configuration. Do not use service credentials as an application password.

The existing authorized OpenAI key is supplied privately in backend configuration; the supervisor
does not need a separate API account, project or subscription. AI availability is controlled by
that configuration, readiness checks, credits and remaining budget. No new model, budget or
credential is selected automatically. Ordinary viewing/editing does not need an OpenAI request.

## How to use Meri Comic

1. Register or sign in; complete email confirmation if requested by the existing Auth setup.
2. Open the dashboard and choose to create a new comic.
3. Enter your story. Optionally request refinement and explicitly accept the suggestion.
4. Configure pages and each page's panel count; select language, genre, art style and LTR/RTL.
5. Configure character profiles and any supported reference images.
6. Review the configuration, estimated application credits and generation requirements.
7. If enabled by the owner, deliberately start generation and monitor persisted progress.
8. Open the generated comic in the editor. Edit dialogue/narration and save changes.
9. If needed, deliberately recover missing/failed artwork or regenerate one selected panel;
   existing successful artwork is preserved until replacement succeeds.
10. Save/reopen and manage comics through the library. Publish completed comics where supported,
    while observing the current public-reader artwork limitation.

Refinement, generation and panel regeneration/recovery consume provider usage; AI generation
also uses the existing application-credit rules. The review estimates are not invoices or
guaranteed dollar caps. Draft editing, navigation, text editing and saving do not deliberately
invoke paid AI. Uploading an existing supported reference is not image generation. Do not
confuse local character-design presets with actual AI reference generation.

## Supervisor evaluation guide

Start the chosen execution method; check health; sign in using your own new application account
or an authorized test account; inspect dashboard/library; create a draft and configure a short
story and characters. If AI is disabled, evaluate draft configuration and authorized existing
content without requesting generation. If the owner has enabled AI and transferred accounting,
the recommended **optional manual** initial test is one page with two panels and minimal
reference inputs. Review its estimates first; this test is not started automatically.

Observe progress, open the editor, adjust dialogue/narration, save and reopen the comic.
Review credits and implemented recovery controls without repeatedly generating. Public reading
has known gaps, so missing public artwork is not evidence that private generation failed.
Coordinate any paid action and exclusive backend use with the owner.

## Testing (offline, no paid AI usage)

Existing pytest and Vitest suites use mocks and temporary accounting paths; the backend suite
prohibits real HTTP transports. No new testing framework is needed. Run from the stated folders
using the backend virtual environment created above:

```bash
# backend/ (activated Python environment)
python -m pip install -r requirements-dev.txt
python -m pytest -q
# frontend/ (PowerShell: replace npm with npm.cmd)
npm test
npm run lint      # Existing TypeScript noEmit validation
npm run build     # Production Vite build; not a server
```

Phase 4.4 local results: **277 backend tests, 91 frontend tests, TypeScript and production build
passed**, using dummy process configuration without changing real environment files. Existing
Starlette/httpx deprecation, Vite native-config and bundle-size warnings remain. Tests do not
prove real provider access, database transaction concurrency or Linux image installation.
Separate manual HTTP smoke checks passed for FastAPI root/docs/OpenAPI, mocked-database health,
anonymous protected-API rejection, and Vite root/nested-route fallback. They used temporary
loopback ports, dummy configuration and blocked backend external HTTP; both servers stopped
cleanly. This verifies local startup without claiming live Supabase or browser-rendering validation.

### Docker acceptance and repeatable owner checklist

**Phase 4.4 deployment validation passed, confirmed by the project owner in Phase 4.4.2.**
Docker 28.4.0 / Compose v2.39.4-desktop.1 and the running engine validated the configuration.
Base image downloads, Python/backend dependencies, frontend `npm ci` and the Vite production
build succeeded. Both `meri-comic-backend` and `meri-comic-frontend` images built; both containers
started and reported healthy. Frontend localhost:3000, backend localhost:8000 and all manual
application acceptance tests through Docker passed according to the owner.

This owner-confirmed acceptance supersedes the initial Codex Docker-daemon blocker. It is
distinct from Codex's offline checks and mocked manual HTTP smoke described above. No new live
AI generation test is inferred from general acceptance, and no paid generation was run by Codex.
Read-only Codex inspection of existing image configuration/history and the running frontend
bundle found no configured backend credentials or recognizable private credential patterns.
Manual execution remains supported; no dependencies or Docker settings were changed for acceptance.

The following checklist can be reused on another evaluator's computer:

1. Ensure exclusive backend use and privately review the supplied environment/accounting state.
   For a non-billable integration check the owner may supply an AI-disabled configuration;
   do not edit the owner's working files automatically. Existing job status reads can recover
   interrupted jobs and settle application state even with AI disabled: avoid opening historical
   job views until the owner has reviewed active jobs and explicitly authorized those reads.
2. Run the Docker startup commands above, then `docker compose ps` and
   `docker compose logs --tail=100 backend frontend`. Keep logs private.
3. Open `/health`, `/docs` and the frontend. Verify database-connected health, API access and
   normal authenticated navigation without generating, saving or uploading. An unauthenticated
   request to `http://localhost:8000/api/v1/credits` should be rejected, not expose balances.
4. Directly open and refresh `http://localhost:3000/reset-password` (without submitting a reset)
   to check Nginx SPA fallback. Verify sign-in only with an authorized account if desired.
5. Check mounts with `docker inspect --format '{{json .Mounts}}' $(docker compose ps -q backend)`
   in bash (PowerShell: assign `docker compose ps -q backend` to a variable first). Verify runtime
   is the host directory and evaluation results are read-only. Do not print container `.Config.Env`.
6. Stop with `docker compose down`; confirm private accounting files remain on disk. No test
   should create a new ledger, replay a job or request paid artwork. Repeat manual health/startup
   checks separately after Docker is stopped. Report configuration/readiness errors to the owner.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Docker Desktop/daemon unavailable | Start Docker Desktop, select Linux containers and wait for its engine; check `docker info`. On Linux ask your administrator to start/authorize the engine. Do not install Docker or change OS settings through this project. |
| Port 3000 or 8000 in use | Stop the other execution method or conflicting process. Keep documented ports to preserve API/CORS/redirect compatibility. Vite `--strictPort` prevents a silent change. |
| Missing environment file or `.env.txt` | Verify both exact paths above with hidden extensions visible. Place supplied files, not template placeholders. Do not post their contents. |
| Build secret missing / wrong frontend configuration | Confirm `frontend/.env`, remove unintended Vite overrides from the evaluation copy, then rebuild frontend with `--no-cache`. |
| Browser cannot reach API | Backend must be running on localhost:8000. The API URL needs `http://localhost:8000` or `127.0.0.1:8000`, not Docker's `backend`, not `/api/v1` appended. Check browser network errors and rebuild/restart as appropriate. |
| CORS errors | Owner verifies `CORS_ORIGINS` contains the exact browser origin, including port. Recreate backend after configuration changes. Do not use `*` or disable authentication. |
| Startup rejects HTTP origins | Local evaluation uses `APP_ENV=development`; production settings require HTTPS. Ask the owner for the correct local configuration. |
| Supabase disconnected or DNS/TLS failure | Check Internet/VPN/firewall and system time, existing project availability and owner-supplied URL. Contact owner; do not create a replacement project. |
| Login/JWT verification fails | Use application login credentials, confirm email if required, check system clock and supplied issuer/audience/JWKS project match. Ask owner; never bypass verification or paste service credentials into the browser. |
| Authentication redirect/recovery fails | Use `http://localhost:3000` consistently. Owner should inspect the existing allowed redirect URLs, especially `/reset-password`. Do not change cloud Auth settings during evaluation. |
| Database readiness error | Contact the owner with the safe error code/category. Historical runbooks are maintenance records: do not execute migrations, recovery SQL, alter RPCs or policies. |
| Missing/expired artwork URL | Reopen/reload the authorized comic to obtain fresh signed URLs. Check connectivity/session. Public artwork hydration is a known limitation. Do not make private Storage public or reveal storage paths. |
| OpenAI authentication error | Owner verifies backend key/model access and process overrides privately. This is separate from Supabase login. Do not obtain your own API subscription or repeatedly retry. |
| OpenAI quota/rate limit/timeout | Stop repeated requests; owner checks provider status/quota and billing. Ambiguous billed attempts may remain unknown in the ledger. Do not erase reservations or infer zero usage. |
| AI disabled / budget exceeded / unresolved usage | Follow supplied owner configuration. Do not toggle AI, raise the $5 budget or delete accounting history. Owner reconciles verified billing only when necessary. |
| Interrupted generation | No automatic paid replay. Reopen deliberately only after owner review; status recovery may settle credits. Preserve completed panels; any deliberate recovery/regeneration can consume credits/provider usage. There is no safe paid cancellation. |
| Backend refuses absent ledger | Obtain existing accounting handover. Do not create an empty database to satisfy the guard. |
| Bind directory/permission error | Prepare both documented directories; restore supplied accounting, Docker file sharing or UID 10001 permissions. Do not delete state or loosen permissions globally. |
| Unhealthy backend/container dependency waiting | Inspect private logs and the JSON `/health` result. HTTP 200 with `unhealthy` means DB disconnected. Correct supplied configuration/connectivity with the owner, then rerun startup. |
| Python install fails on another OS | Confirm Python 3.14 and supported architecture, Internet/package-index access, and retry after restoring connectivity. The owner verified successful Linux installation with the existing pins; the precise earlier transient failure remains unknown. Do not randomly downgrade Python/Pydantic or upgrade dependencies. |

## Known limitations

- Private reading preview displays the selected page rather than the complete multi-page comic.
  Public artwork hydration currently lacks usable image URLs. Reader navigation, sizing and RTL
  labels need improvements; existing public routes are not a complete public artwork experience.
- Editor usability, Urdu typography, small overlays, panel badges, variable page heights,
  responsive layouts and keyboard/modal accessibility require planned improvements.
- Explore genre mapping/author-cover metadata and some profile persistence/loading-error surfaces
  have gaps. Character-design presets, sample plans, disabled checkout and demo/reset vestiges remain.
- Exactly one backend worker/host is supported. Generation uses in-process tasks, not a durable
  external queue. There is no safe paid cancellation; interrupted calls can require billing review.
- Real payments and PDF export are deferred. Maximum-scale live generation, live PostgreSQL
  concurrency and exact stored text equality were not independently verified.
- Shared cloud deployment plus independent local ledgers cannot enforce one global provider
  budget. Only one AI-enabled backend may operate at a time; transferred state must be authoritative.
- Signed artwork URLs expire and may remain valid for their bounded lifetime after visibility
  changes. No immediate revocation guarantee is made.

These accepted/deferred gaps are recorded in the retained Phase 5.0 audit/roadmap. This task
does not fix them or start Phase 5.1.

## Development roadmap

Core application/auth/content milestones and Phase 4 real AI integration, recovery, credit
accounting and multilingual work are accepted for the current FYP scope. Phase 4.4 adds this
deployment/handover preparation. Phase 5.0 planning is complete. Pending Phase 5.1 covers private
and public reading; subsequent planned work addresses editor/overlays, remaining functionality,
responsive/accessibility polish and final acceptance. All require owner approval.

## Project team and academic information

| Item | Information |
| --- | --- |
| Project | Meri Comic — AI-Powered Comic Generation Platform |
| Academic context | Final Year Project (FYP) |
| Institution / department / degree | [To be supplied by project owner] |
| Team members / registration numbers | [To be supplied by project owner] |
| Supervisor | [To be supplied by project owner] |
| Academic session | [To be supplied by project owner] |

No names or registration numbers have been inferred from machine usernames or sample data.

## Supervisor source distribution

From the project root, use Python 3.14 (no third-party dependencies):

```powershell
python scripts/package_supervisor.py
```

```bash
python3.14 scripts/package_supervisor.py
```

Output: `handover/Meri_Comic_Phase_4_Supervisor_Review.zip`, extracting into `Meri_Comic/`.
The script uses filesystem allowlists, including untracked/ignored source and migrations;
it does not depend on `git archive`. It preserves the working repository. It refuses to
overwrite an existing ZIP; move the old ZIP aside before rebuilding. It checks recognizable
credential patterns without revealing matches, verifies ZIP CRCs, entry names and exact bytes,
and includes a SHA256 manifest. Pattern scanning is an additional check, not a universal detector.
Review any newly added source/static assets before repackaging; extend the allowlist if needed.

Included: frontend/backend source, tests, manifests/lockfile, Docker/static-server configuration,
safe templates, four reusable migrations, two comment-only synthetic maintenance examples,
specialized docs and historical evaluation **code** needed by tests.
Excluded: real environment files, Git history, internal memory, local dependencies/virtual
environments, build outputs, caches, runtime ledgers/backups/locks, evaluation results, research
artwork, sensitive logs and private user data. Never execute historical paid evaluation runners or uncomment maintenance examples as setup.
Original incident-specific executable SQL is kept privately outside the distributable migration directory. No production database or artwork export is part of the handover.

Send the source ZIP through the owner's chosen channel. Supply the two configuration files and
the separately verified accounting handover **privately**, after arranging exclusive execution.
This project does not upload, publish, commit or send the archive automatically. Docker acceptance
has passed on the owner's machine; use the repeatable checklist when transferring to another machine.
The owner explicitly authorizes this source repository to remain **public**. Public source does not
include private environment configuration, AI accounting or application data. The supervisor receives
required configuration separately through a secure channel; no new Supabase project or database
setup is needed. Previously published identifiers belong to owner-authorized test data and remain
in earlier Git commits by explicit owner decision. Current documentation uses synthetic examples
or removes incident details; history has not been rewritten. See the
[release report](docs/supervisor-release-preparation.md) for review and snapshot information.

## Release warning assessment

The Phase 4.4.2 read-only npm audit reports **one low-severity vulnerability**, in the direct
development dependency esbuild 0.27.7. The [maintainer advisory](https://github.com/evanw/esbuild/security/advisories/GHSA-g7r4-m6w7-qqqr)
describes a Windows path traversal in esbuild's own `servedir` development server, patched in
0.28.1+. The reviewed deployment builds on Linux and serves static files with Nginx; the manual
workflow starts Vite, and project scripts do not start esbuild's `servedir` server. It is not a
blocker for these evaluation workflows. Do not expose development tooling or invoke the vulnerable
standalone server. Schedule a targeted dependency update and regression checks in a future
approved maintenance phase; no dependency changes or forced audit fixes were performed here.

The lockfile identifies lifecycle-install scripts in esbuild (including the nested tsx copy),
protobufjs, optional fsevents and the legacy Google GenAI dependency. Successful installs do
not make every script trustworthy, but the reported notices alone are not evidence of compromise.
No install-script policy was weakened. The exact original install-script warning text was not
provided, so no more specific diagnosis is claimed. Deprecated `node-domexception` is transitive
through the existing Google GenAI dependency chain; removing unused legacy packages is future work.
The Vite `__dirname` warning concerns a future config-loader default. The approximately 711 KB
uncompressed JavaScript bundle is a performance warning. pip/npm update notices are informational.
These items do not block the accepted academic deployment; broader upgrades/optimization are deferred.

## Security and API usage

Never commit or publicly distribute sensitive environment files or the private accounting
handover. Do not share owner credentials. Backend service-role and OpenAI credentials remain
server-only; authentication/authorization are unchanged and private comics remain protected.
Frontend configuration is public; a publishable/anon key is not a substitute for backend secrets.
Internet connectivity is required for the supplied cloud services and externally loaded fonts.

AI actions consume provider usage; application credits are separate. Only one AI-enabled backend
instance should operate against this shared deployment at a time. Preserve all usage, unknown
reservations, credit history and existing artwork. Codex performed no migrations, paid calls,
live database or Storage changes during deployment/release preparation. Owner-confirmed application
acceptance is separate evidence and does not establish a new live AI test. Phase 5.1 remains unstarted.
