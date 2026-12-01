# Isolated AI evaluation harness

The evaluation package is separate from `app/`, production generation routes, Supabase, authentication, and credit accounting. It provides the approved schemas and prompts, fixed cases, OpenAI adapters implementing the provider protocols, local records, a persistent budget ledger, and dry-run/live CLI gates. It has no database integration and never uploads results to Supabase.

## Provider and schema

- Text: `gpt-6-luna` through `POST /v1/responses`, strict Structured Outputs, `max_output_tokens=4000`, `store=false`.
- Images: `gpt-image-2.6-sunburst` through `/v1/images/generations` for the canonical character reference and `/v1/images/edits` for reference-guided panels. PNG, 1024x1024, low quality.
- Credentials are read only from `MERI_EVAL_OPENAI_API_KEY`. Never use a Supabase service-role key as an AI credential.
- The evaluation `StyleConfig` is closed and uses five required nullable fields: `shot_type`, `camera_angle`, `lighting`, `mood`, and `color_palette`. Pydantic rejects extra keys and invalid values; the same generated JSON Schema is sent to strict Structured Outputs.
- The exact input-token count endpoint is not called because its billing status is undocumented. Text requests use an approximate local UTF-8 request-size heuristic, not an exact token cap. Returned provider usage, when available, is used for cost reconciliation.

## Budget and ledger

The approved total API authorization is **$30.00**. It is not a target to spend and estimates are not guaranteed billing caps. The existing controlled experiment estimate remains approximately **$2.82390**, composed of text calls ($0.02700 with one approved manual retry each), image outputs ($0.24690 with one retry each), image prompt input ($0.05000), and the image-reference allowance ($2.50). These calculations use the verified Standard pricing listed in the specification; the token-count endpoint is excluded and remains unverified for billing.

Both scripts use `results/cost-ledger.jsonl`. They load prior reservations, reserve before each request, reconcile actual usage after every provider response, and retain estimated cost when usage is unknown. The local ledger blocks a request when its estimate would exceed the remaining `$30.00`. A request can still cost more than its estimate; reconcile provider billing before continuing if usage is missing or actual cost is above estimate. Failed and ambiguous requests are recorded and never automatically repeated.

## Commands

From `backend/`:

```powershell
python -m pytest -q tests/test_evaluation_harness.py tests/test_openai_evaluation_adapters.py
python -m evaluation.scripts.run_text
python -m evaluation.scripts.run_images
```

Dry-run is the default and makes no network calls. Dry-run manifests enumerate six text cases and all five planned image outputs. The manual regeneration is not sent in live mode unless explicitly approved.

Live evaluation requires the operator to configure `MERI_EVAL_OPENAI_API_KEY` in the backend environment and explicitly pass `--live`. Do not place the secret in source control, frontend environment variables, command-line arguments, or chat.

First text evaluation command (explicit live opt-in; makes six paid calls):

```powershell
python -m evaluation.scripts.run_text --live
```

First image evaluation command requires an approved explorer profile produced/reviewed from the text results; the manual regeneration needs an additional explicit flag:

```powershell
python -m evaluation.scripts.run_images --live --character-description "<reviewer-approved canonical explorer description>" --approve-regeneration
```

These commands do not run automatically. Confirm account model access, image organization verification, billing readiness, data controls, current prices, and remaining ledger budget before launching. The user must explicitly initiate any live command. Images and JSONL records remain in ignored `results/` paths locally.

## Manual retries

The harness never retries automatically. A single failed text case may be retried only when its failed record exists and both flags are supplied:

```powershell
python -m evaluation.scripts.run_text --live --retry-test-id text-english-english --approve-manual-retry
```

A failed panel may be retried only when its failed record exists, an approved local canonical PNG is provided, and both flags are supplied:

```powershell
python -m evaluation.scripts.run_images --live --retry-output-id panel-a-book-discovery --reference-image evaluation/results/images/explorer-reference.png --approve-manual-retry
```

Each manual retry is a new reserved and billed request. The planned panel-B regeneration is a separate test output and requires `--approve-regeneration`.
