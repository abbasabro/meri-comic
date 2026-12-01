# Phase 4 public supervisor release ? acceptance and publication review

## Accepted application and deployment

The owner accepts Phase 4 functionality and Phase 4.4 deployment. Docker 28.4.0 and Compose
v2.39.4-desktop.1 validated configuration, base downloads, Linux Python 3.14/Pydantic 2.14.2/Core
2.50.2 dependency installation, frontend npm-ci/production build, both image builds and healthy
container startup. Frontend localhost:3000, backend localhost:8000 and manual application acceptance
through Docker passed according to the owner. Manual non-Docker execution remains supported.
Earlier download/index failures resolved on retry without dependency changes; precise cause remains
unknown. No new paid AI generation is inferred from Docker acceptance.

Prior Codex offline checks passed 277 backend/91 frontend tests, TypeScript, production build and
mocked manual HTTP startup/SPA checks. Existing Docker image configuration/history and frontend
output were inspected read-only for backend credentials. No application functionality, UI,
dependency versions or working Docker configuration was changed for public release finalization.
Phase 5.0 planning is complete; Phase 5.1 remains unstarted pending owner approval.

## Explicitly authorized public source and preserved history

The owner explicitly authorizes `https://github.com/abbasabro/meri-comic` to remain **PUBLIC**.
Do not change repository visibility. The owner reviewed the historical test-account identifiers
and application-credit acceptance evidence and authorizes their retention as authorized test data,
provided no credentials or confidential third-party data are exposed. Git history is intentionally
preserved. Sanitizing current files does not erase historical versions in prior public commits.
Previously reviewed test identifiers alone no longer block this release.

Current documentation removes unnecessary account/comic/job/panel/asset identifiers, private
acceptance titles/balances, provider request IDs, operator names and machine-specific setup paths.
Original evidence is preserved locally in ignored memory, never staged or included in the ZIP.
Public source is distinct from private environment configuration, private AI accounting and private
application data. Source visibility does not grant access to saved private comics or backend keys.

## Migration and incident separation

Four reusable schema migration files remain unchanged under `backend/migrations/`. The existing
Supabase schema/RPCs/Auth/Storage are deployed; supervisor execution requires no new Supabase
project, database setup or SQL execution. No schema or live data was modified during this work.

Two incident-specific executable recovery/reconciliation originals were preserved privately and
removed from the public candidate migration directory. Their replacement documentation is in
`backend/maintenance-examples/`: `.sql.example` files containing only SQL comments and clearly
synthetic identifiers. They are non-executable explanations, not migrations. Do not uncomment,
run or include them in a migration runner. Two existing static tests now read these examples and
assert their comment-only format while retaining historical guard/invariant checks.

## Research review and provenance limits

All 31 tracked research files (18 texts/13 illustrations) were reviewed; details are in
[the research review](research-materials-review.md). No personal photos, private application
screenshots or obvious confidential material was identified. The Comfy image includes workflow
metadata, with no detected credential/personal fields. One unnecessary agent link was generalized.
Research files were preserved; the supervisor ZIP continues excluding them.

Provider/model publication terms and team ownership cannot be proved by visual inspection alone.
The artifacts appear to be project evaluation prompts/outputs; no actual restrictive attribution,
confidential third-party source or publication prohibition was found. They are retained under the
owner's explicit public-release/preservation instructions. Original authorship/model-specific
licensing remains a documented verification limit, not a new license grant or an identified
publication blocker. The optional owner-provenance question was unanswered at final review.

## Security inspection and limitations

The inspection utility checks working source, explicit staged blobs, history, local frontend output
and ZIP contents using recognizable credential patterns and exact privately configured values.
When local original-evidence mapping is available, current-release checks additionally reject its
real operational identifiers. Historical owner-authorized test data is intentionally retained.
There is no claim that scanning proves absence of every possible sensitive format or license issue.

Private env files, runtime/evaluation data, usage ledgers, internal memory, local agent checkpoint
refs, logs, dependency directories, build artifacts and generated ZIPs are excluded. Original
one-time SQL is excluded by ignore/packaging rules. No key leak was established in the baseline;
a historical Gemini template placeholder was correctly classified as a placeholder.

Existing local helper refs are not main ancestors and must not be published. Push only main and
the named release tag; never --all, --mirror or force. Existing warnings remain: one low esbuild
Windows standalone-servedir advisory, deprecated transitive node-domexception, install-script
notices, Vite future-loader warning, ~711 KB bundle and pip/npm notices. These are documented
maintenance items, not reasons to upgrade working dependencies in this release.

## Supervisor files and accounting

Public source includes frontend/backend code, tests, Docker/Nginx/Compose/startup configuration,
dependency manifests and npm/Bun lockfiles, safe environment templates, four reusable migrations,
two synthetic comment-only incident examples and technical documentation. The root README is the
single setup/usage guide. Academic placeholders remain institution/department/degree, team and
registration numbers, supervisor and session; no details were invented.

The owner supplies separately through a secure channel:

1. `frontend/.env` and `backend/.env` at those exact project-relative destinations.
2. Consistent authoritative `backend/runtime/ai-usage.sqlite3` accounting, preserving requests,
   events and unknown reservations; preserve required sidecars if using a cold copy.
3. Existing `backend/evaluation/results/cost-ledger.jsonl`, if present at the authoritative source.
   Genuine absence must be confirmed by the owner, not fabricated as an empty accounting history.
4. Authorized application test login if desired; this is distinct from backend credentials.

Stop all backend/evaluation processes before transferring accounting. Prefer consistent SQLite
backup, verify hashes privately, and return updated authoritative state before another machine
resumes. Only one backend instance may operate against the shared deployment at a time. Independent
local ledgers do not coordinate a global budget. The $5 development/$5 demonstration/$20 future
allocation is unchanged, not a provider-enforced cap. Credits are separate from provider dollars.
No accounting was initialized, reset, reconciled or copied into public source/ZIP.

## Packaging and approved Git procedure

The existing `scripts/package_supervisor.py` creates the supervisor ZIP with a SHA256 manifest,
credential-pattern checks, CRC/name/byte verification and required-file inspection. Preserve an
older archive privately before rebuilding. Output remains
`handover/Meri_Comic_Phase_4_Supervisor_Review.zip`; it is not staged or pushed.

The explicit `scripts/supervisor-stage-paths.txt` manifest contains only reviewed paths. Do not
use blanket staging. After final inspection passes, verify branch/main/remote and an
unused release tag, inspect source/ZIP, stage this manifest, review cached diff and rerun inspection.
The owner already authorizes these operations conditional on clean final review:

```bash
git --literal-pathspecs add --dry-run --pathspec-from-file=scripts/supervisor-stage-paths.txt
git --literal-pathspecs add --pathspec-from-file=scripts/supervisor-stage-paths.txt
git diff --cached --check
git diff --cached --stat
python scripts/inspect_release.py
git commit -m "feat: complete Phase 4 AI integration and supervisor deployment preparation"
```

Capture the new commit immediately and tag that exact snapshot before any Phase 5 changes.
PowerShell:

```powershell
$reviewCommit = (git rev-parse HEAD).Trim()
git tag -a v0.4.0-supervisor-review $reviewCommit -m "Accepted Phase 4 supervisor review snapshot"
git push origin "${reviewCommit}:refs/heads/main"
git push origin refs/tags/v0.4.0-supervisor-review
git ls-remote origin refs/heads/main refs/tags/v0.4.0-supervisor-review 'refs/tags/v0.4.0-supervisor-review^{}'
```

Linux/macOS equivalent:

```bash
review_commit=$(git rev-parse HEAD)
git tag -a v0.4.0-supervisor-review "$review_commit" -m "Accepted Phase 4 supervisor review snapshot"
git push origin "${review_commit}:refs/heads/main"
git push origin refs/tags/v0.4.0-supervisor-review
git ls-remote origin refs/heads/main refs/tags/v0.4.0-supervisor-review 'refs/tags/v0.4.0-supervisor-review^{}'
```

Remote main and the peeled annotated tag must equal the captured commit. Do not rewrite history
or publish a separate GitHub Release. Final execution outcomes/hash are recorded in the completion
report and ignored local memory; this precommit procedure is not evidence that a push occurred.
Stop after release finalization. No paid requests, SQL execution, live DB/Storage mutations or
Phase 5.1 implementation are authorized by this publication task.
