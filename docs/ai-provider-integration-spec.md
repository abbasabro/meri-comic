# Meri Comic — AI Provider Integration Specification

> Phase 4.1 now uses production integration and manual frontend acceptance. The separate paid evaluation sequence below is historical planning, not the current execution workflow. See [production setup](production-ai-setup.md). No live provider call is established by this specification.

**Status:** Provider adapter implementation beginning; account-specific checks remain open  
**Verified:** 2026-11-27  
**Provisional candidates:** Text `gpt-6-luna`; image `gpt-image-2.6-sunburst`  
**Live requests / API spend:** None. The total approved API spending authorization is $30.00; it is not a target or permission for this assistant to make paid calls.

This document uses official OpenAI API documentation only for provider claims. Account-specific access, billing, geographic eligibility, organization verification, and data-control settings cannot be confirmed from public docs and remain to be checked in the project’s API account.

## Decision summary

| Requirement | Text model | Image model | Status |
|---|---|---|---|
| API availability | Model page lists Responses `/v1/responses`; actual project access is account-specific | Image model page lists `/v1/images/generations` and `/v1/images/edits`; organization verification may be required | **Documented; account access UNVERIFIED** |
| Exact model ID | `gpt-6-luna` | `gpt-image-2.6-sunburst` | **Verified** |
| Request format | Responses JSON request with `text.format.type=json_schema` | Image API generation for the reference; image edits with the reference image for panels | **Verified** |
| Structured output / reference input | Structured Outputs supported; `style_config` uses a closed Pydantic model | Edit endpoint accepts image inputs; reference conditioning does not guarantee character consistency | **Supported; validation remains required** |
| Usage reporting | `input_tokens`, `output_tokens`, total and detail fields | Image response documents `input_tokens`, `output_tokens`, image/text token details and totals | **Documented; reconcile all fields** |
| Pricing | Standard: $0.10/M uncached input; $0.50/M output, confirmed on the model page | Standard: $5/M text input; $8/M image input; $30/M image output | **Standard rates verified 2026-11-27** |
| Evaluation compatibility | Six cases and 4,000 output-token cap fit. A local byte-size heuristic is used; exact input-token preflight and its billing remain unresolved. Urdu quality must be measured. | Five-image sequence is supported. Reference input token usage is variable and the plan reserve is an estimate, not a cap. | **Adapter implementation underway; live evaluation remains gated** |

**Recommendation: Adapter implementation may proceed.** Standard GPT-6 Luna pricing is $0.10/$0.50 per million tokens on its model page. The lower $0.05/$0.25 figures on the central pricing page are the Batch/Flex rates (50% of Standard); Fast is 2x Standard. Standard is the estimate basis. Token-count endpoint billing remains UNVERIFIED, so the adapters do not call that endpoint. Before any paid live evaluation, verify account model access, image organization verification, billing readiness, data controls, and current account limits. The $30.00 total authorization remains the approved ceiling, not a guaranteed billing cap. Do not start Phase 4.1 from this document.

## A. Provider architecture

### Provider-independent design

Keep application/business code independent of vendor request objects. The evaluation package defines `TextProvider`, `ImageProvider`, `ProviderResponse`, `Usage`, and single-call execution helpers in [`backend/evaluation/scripts/providers.py`](../backend/evaluation/scripts/providers.py) and [`backend/evaluation/scripts/execution.py`](../backend/evaluation/scripts/execution.py). The adapter implements those boundaries; schemas, scoring, cost calculation, and request orchestration do not depend on SDK response classes.

Current module boundary:

```text
backend/evaluation/
  scripts/providers.py                 # existing vendor-neutral protocols
  adapters/openai_text.py             # Responses API transport and normalization
  adapters/openai_image.py            # Images API transport and normalization
  scripts/execution.py                # existing one-attempt budget gate
```

The live adapter modules are evaluation-only and do not connect to production routes or business logic.

### Configuration and secrets

- Read a dedicated backend environment variable such as `MERI_EVAL_OPENAI_API_KEY`; never read a Supabase service-role key as provider credentials.
- Keep the key server-side and out of source files, frontend variables, prompts, request records, exception messages, and console output.
- Select models with fixed configuration values, not user-provided model IDs.
- Use bounded HTTP timeouts. Normalize provider exceptions to status/category, safe error code, request ID, retry-after metadata, and usage/cost-known flags. Do not log raw authorization headers or unsanitized response bodies.
- Set SDK retries to zero if an SDK is selected, or use one transport attempt. The harness and evaluation policy require no automatic retries. A timeout or connection loss can leave provider execution/billing uncertain; record it as unknown, reconcile account usage, and do not replay automatically.
- Keep raw text results and image bytes in a restricted local evaluation directory. Store redacted record metadata separately. Do not upload evaluation images to Supabase.

### Error handling

OpenAI’s documented error body uses an `error` object with fields such as `message`, `type`, `param`, and `code`; HTTP status and headers carry additional context. For example, rate limit cases use HTTP 429 and may include `Retry-After`; overload can be 503. Normalize without exposing the original message to end users or logs. Store a safe error code/category and request ID. A failed attempt remains in the budget ledger; if usage is absent or the outcome is ambiguous, conservatively reserve the request estimate and reconcile before continuing. [Error codes](https://developers.openai.com/api/docs/guides/error-codes) and [rate-limit headers and behavior](https://developers.openai.com/api/docs/guides/rate-limits) (verified 2026-11-27).

## B. Text request specification

### Verified API contract

- **Exact model ID:** `gpt-6-luna`.
- **Endpoint:** `POST https://api.openai.com/v1/responses` (`/v1/responses`). The model page lists this endpoint and marks Structured Outputs supported. [GPT-6 Luna model page](https://developers.openai.com/api/docs/models/gpt-6-luna) (verified 2026-11-27).
- **Request shape:** provide `model`, the fixed `instructions`/`input`, `max_output_tokens`, and `text.format`. Set `store: false` for the evaluation. The Responses request reference documents these fields. [Create a model response](https://developers.openai.com/api/reference/resources/responses/methods/create) (verified 2026-11-27).
- **Structured format:**

```json
{
  "type": "json_schema",
  "name": "meri_comic_evaluation_storyboard",
  "strict": true,
  "schema": "<provider-compatible closed JSON Schema>"
}
```

  Responses uses `text: {"format": ...}`. Strict Structured Outputs requires every object to declare `additionalProperties: false` and all properties to be required; nullable values can be represented with a union including `null`. Only the documented JSON Schema subset is accepted. [Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs) (verified 2026-11-27).
- **Output token setting:** set `max_output_tokens: 4000` for each required case. The Responses API field is an upper bound that includes visible output and reasoning tokens; the model page lists a 128,000-token model maximum. The required 4,000 cap is within that limit. It does not guarantee 4,000 visible JSON tokens. Check `status`, `incomplete_details`, refusal content, and then parse and validate the JSON. Do not continue a truncated response with another generation call. [Responses API reference](https://developers.openai.com/api/reference/resources/responses/methods/create), [GPT-6 Luna model page](https://developers.openai.com/api/docs/models/gpt-6-luna) (verified 2026-11-27).
- **Input-token limit:** Responses create has no documented `max_input_tokens` request parameter. The adapter applies a local UTF-8 request-byte heuristic, not an exact token counter or guaranteed 2,500-token limit, and does not call `POST /v1/responses/input_tokens`. The count endpoint returns a count, but official documentation does not explicitly state whether it is billable or free: billing remains **UNVERIFIED**. No token-count request is made by this harness. [Token-counting guide](https://developers.openai.com/api/docs/guides/token-counting), [input-token count reference](https://developers.openai.com/api/reference/resources/responses/subresources/input_tokens/methods/count) (verified 2026-11-27).
- **Usage:** record `usage.input_tokens`, `usage.output_tokens`, `usage.total_tokens`, `usage.input_tokens_details` (including cached and cache-write fields where present), and `usage.output_tokens_details.reasoning_tokens` where present. Usage records include generated tokens beyond visible text. [Responses API reference](https://developers.openai.com/api/reference/resources/responses/methods/create), [token-counting guide](https://developers.openai.com/api/docs/guides/token-counting) (verified 2026-11-27).
- **Rate limits:** model rate limits vary by tier and account. The public model page lists Free as unsupported and tier-specific RPM/TPM values; the project’s live values must be confirmed in its organization settings. Record `Retry-After` and available `x-ratelimit-*` headers. These headers do not authorize an automatic retry. [GPT-6 Luna model page](https://developers.openai.com/api/docs/models/gpt-6-luna), [rate limits guide](https://developers.openai.com/api/docs/guides/rate-limits) (verified 2026-11-27).
- **Error response:** normalize HTTP status plus the structured `error` fields; distinguish invalid request/schema, authentication, rate/spend limits, and temporary overload. A 429 or 503 attempt may have uncertain usage; reserve conservatively and reconcile before any manually approved subsequent attempt. [Error codes](https://developers.openai.com/api/docs/guides/error-codes) (verified 2026-11-27).

### Six required calls

Use the existing exact fixed story strings and cases from [`backend/evaluation/scripts/cases.py`](../backend/evaluation/scripts/cases.py) with the plan’s prompt requirements and evaluation prompt template. Make exactly one generation call for each: English/English, English/Roman Urdu, English/Urdu script, Roman Urdu/English, Roman Urdu/Roman Urdu, Roman Urdu/Urdu script. The separate optional Urdu-input cases and 5-page scale test remain outside this required run.

### Schema compatibility issue

The former `style_config: dict[str, object]` has been replaced with the closed `StyleConfig` Pydantic model. Every key is required and nullable, unknown keys are rejected, all objects set `additionalProperties: false`, and the adapter submits the generated model JSON Schema in strict mode. Pydantic still enforces semantic constraints and cross-field rules after parsing.

The six required request output cap is supported. The local input-size check is only a byte-size heuristic and does not prove a token ceiling; response usage is recorded after each call. Token-count preflight billing remains UNVERIFIED and is not used.

## C. Image request specification

### Verified API contract

- **Exact model ID:** `gpt-image-2.6-sunburst`.
- **Text-to-image endpoint:** `POST https://api.openai.com/v1/images/generations`, with JSON fields such as `model`, `prompt`, `n: 1`, `size`, `quality`, and `output_format`.
- **Reference-guided image endpoint:** `POST https://api.openai.com/v1/images/edits`, multipart form input containing `model`, the canonical explorer image, and the panel prompt. The API reference includes `gpt-image-2.6-sunburst` among supported edit models and describes image edits as modifying/extending source images. Use one reference image for each of the three initial panels and the manual regeneration. The documentation does not guarantee that a reference-based edit will preserve identity or produce a sufficiently different comic-panel composition; that is what the controlled quality evaluation measures.
- **Image input limits depend on transport and parameter.** For multipart `image` file uploads, the edit reference documents supported formats and a per-file limit below 50 MB for listed GPT Image models, up to 16 inputs; the parameter text does not explicitly name `gpt-image-2.6-sunburst` in that list, although the same reference lists 2.6 as a supported edit model. Applying that multipart size bound specifically to 2.6 is therefore **UNVERIFIED**. For JSON `images[].image_url` (HTTPS URL or base64 data URL), the API reference specifies `maxLength: 20971520` for the URL string; this is a schema character-length limit, not a documented 20 MB binary-image limit. A general image-file size cap for JSON `image_url` is **UNVERIFIED**. The image-generation guide separately specifies a 50 MB maximum for a `markup` annotation file; this applies only to markup, not ordinary image references. Do not apply the markup limit to the canonical explorer reference. Use a modest local PNG and confirm the current endpoint contract before live evaluation. [Image edit reference](https://developers.openai.com/api/reference/resources/images/methods/edit), [image-generation guide](https://developers.openai.com/api/docs/guides/image-generation) (verified 2026-11-27).
- **Output:** set PNG output and explicitly choose `size: "1024x1024"`, `quality: "low"` for the cost-bounded initial comparison. These settings match the plan’s low-quality 1024-square output estimate; they are experimental settings, not a quality recommendation for production. The docs list common dimensions and qualities and support custom sizes subject to constraints. Larger dimensions/quality change token usage and cost. [Create image reference](https://developers.openai.com/api/reference/resources/images/methods/generate), [image-generation guide](https://developers.openai.com/api/docs/guides/image-generation) (verified 2026-11-27).
- **Image reference fidelity:** GPT Image supports editing/reference inputs, but no parameter or documentation promises recurring-character identity across separate calls. The guide specifically notes recurring-character consistency can sometimes fail. The `input_fidelity` field is documented for other model variants and must not be guessed for GPT-Image-2.6; leave it out unless the exact model reference documents it. [Image-generation guide](https://developers.openai.com/api/docs/guides/image-generation) (verified 2026-11-27).
- **Response and usage:** Images API returns base64 image data by default. Its documented `usage` includes `input_tokens`, `input_tokens_details.text_tokens`, `input_tokens_details.image_tokens`, `output_tokens`, `output_tokens_details.image_tokens`, and `total_tokens`. Capture usage and actual response settings when present. Treat missing usage as unknown, not zero. [Images generate reference](https://developers.openai.com/api/reference/resources/images/methods/generate), [Images edit reference](https://developers.openai.com/api/reference/resources/images/methods/edit) (verified 2026-11-27).
- **Generation versus reference usage:** the initial explorer image is text-to-image and has no image-reference input charge. Each later panel request and the selected panel regeneration passes the same canonical explorer reference to the edit endpoint. Text prompt tokens and image-reference tokens are separate input usage categories and separate priced units.
- **Organization availability:** official docs state GPT Image usage may require API Organization Verification. Whether this project’s organization has completed it, whether the account can call this exact model, and current account rate limits are **UNVERIFIED** until checked in the API console. [Image-generation guide](https://developers.openai.com/api/docs/guides/image-generation) (verified 2026-11-27).

### Prompt and output policy

Keep the plan’s artwork/text separation: no lettering or dialogue in image prompts. Use the same model, prompt anchors, reference, size, quality, and format across the reference-guided panels. Save decoded output bytes locally under generated test IDs; the record should include a local path/hash and usage, not duplicate unredacted base64 in ordinary logs. No Supabase upload is part of evaluation.

## D. Pricing and budget protection

### Official pricing checked 2026-11-27; Standard rates distinguished from processing modes

| Model and billable category | Published rate | Notes |
|---|---:|---|
| `gpt-6-luna` uncached input text | Standard $0.10 / 1M | Model page gives Standard rate; lower $0.05/M pricing is the Batch/Flex rate. Cached input is $0.01/M. |
| `gpt-6-luna` output | Standard $0.50 / 1M | Includes generated reasoning tokens in `output_tokens`; lower $0.25/M is Batch/Flex. Fast is 2x Standard. |
| `gpt-image-2.6-sunburst` image-model text input | $5 / 1M tokens | A separate input category from reference-image tokens. |
| `gpt-image-2.6-sunburst` image input | $8 / 1M tokens | Cached input listed at $2/M; no cached-input discount assumed for direct Images API. |
| `gpt-image-2.6-sunburst` image output | $30 / 1M tokens | Image generation cost depends on actual output token usage. |

Sources: [GPT-6 Luna model page](https://developers.openai.com/api/docs/models/gpt-6-luna), [central API pricing page](https://developers.openai.com/api/docs/pricing), [image generation cost calculator](https://developers.openai.com/api/docs/guides/image-generation#calculating-costs). The model page publishes GPT-6 Luna Standard input/output at $0.10/$0.50 per million tokens. The central pricing table's lower $0.05/$0.25 figures are Batch/Flex rates (50% of Standard); Fast is 2x Standard. The image pricing table distinguishes Standard and Batch; use Standard image rates above. Do not use Fast, Batch, Flex, background processing, or regional processing for this baseline. Pricing checked 2026-11-27; recheck immediately before approved execution.

The official calculator lists **823 output tokens / $0.02469** for one GPT-Image-2.6 low-quality 1024×1024 image and expressly excludes text input, image input, and streamed partial images. Thus the harness’s earlier arithmetic is a planning calculation only. The 312,500-token image-reference reserve at $8/M is exactly $2.50. Actual reference-image token usage varies with image input and processing; no request-level maximum image-input token parameter was verified.

### Approved $30.00 total authorization and experiment estimate

The full controlled experiment remains estimated at $2.82390 under the approved plan assumptions; this is a planning estimate and not a guaranteed maximum. The broader authorization is $30.00 and is not a spend target. The estimate uses official Standard rates verified 2026-11-27: GPT-6 Luna $0.10/M input and $0.50/M output from its [model page](https://developers.openai.com/api/docs/models/gpt-6-luna) and the Standard column of the [API pricing page](https://developers.openai.com/api/docs/pricing). The lower Luna figures shown in the separate Batch/Flex column are not used. The model page states Batch/Flex are 50% of Standard and Fast is 2x applicable rates. Image rates are Standard, not Batch. Recheck rates before paid execution.

| Component | Estimate under plan assumptions |
|---|---:|
| Six text generations at 2,500 input / 4,000 output tokens each; one manual retry for each | $0.02700 |
| Ten image outputs at 823 tokens / $0.02469 each (five planned outputs and one possible manual retry per output) | $0.24690 |
| Ten image prompt inputs at 1,000 text tokens each × $5/M | $0.05000 |
| Image-reference input reserve: 312,500 tokens × $8/M | $2.50000 |
| **Planned aggregate estimate** | **$2.82390** |
| **Unallocated amount under $30.00 total authorization** | **$27.17610** |

The $2.50 image-reference input component is a planned token allowance across eligible panel requests and approved manual retries. It is not a prediction or guaranteed upper bound. Image reference usage is variable and the endpoint exposes no request-level token cap. Token-count endpoint billing remains **UNVERIFIED** and is excluded because no preflight call is made. Before every request, reserve the request estimate against the persistent local ledger; reconcile actual usage after response; retain the reservation if actual usage is unknown; and stop before sending any subsequent request that would exceed the remaining $30.00 authorization. Estimates are not guaranteed billing caps.

### Required per-request controls

1. Compute the conservative estimate before each paid generation call, using the selected model, input/output limits, image count, size, quality, and reference-image estimate. Reserve that amount from the remaining `$30.00` before dispatch. Include token-count cost only if billing is later confirmed and the call is explicitly enabled.
2. If usage is unknown, absent, or cannot be conservatively estimated, do not send the request. After a completed response, calculate a usage-derived cost from response usage and current official rates; record it separately from the estimate. This is not an invoice-confirmed amount. Reconcile the provider’s billing record before continuing.
3. Count failed calls against the estimate. If a timeout makes completion uncertain, do not replay; reconcile usage first. No automatic retry, including transport, rate-limit, or server errors.
4. One manual retry/regeneration is a new paid request and requires explicit approval, request estimate, and enough unreserved budget. The approved panel regeneration is already one of the five planned image outputs; it is not a free retry.
5. Stop when the next estimated request would exceed remaining budget. A preflight estimate is **not** a guaranteed billing cap; never label it as one.

## E. Evaluation execution sequence

1. Confirm model availability, organization verification, current rates, account rate limits, payment/billing readiness, data controls, and remaining headroom under the `$30.00` total authorization. No paid request is made automatically.
2. Make six text generation requests, one for every required input/dialogue language pair. Each uses the fixed story, local byte-size heuristic (not an exact token cap), `max_output_tokens: 4000`, and strict provider JSON Schema. Validate usage, completion status, exact `original_story`, Pydantic constraints, and scores. No automatic retries.
3. After text storyboard review and approval, make one explorer reference image using `/v1/images/generations`, no reference image input, `n=1`, `size=1024x1024`, `quality=low`, `output_format=png`.
4. Use that canonical image for three separate reference-guided panel requests through `/v1/images/edits`, each using the fixed scene and same size/quality/format/settings.
5. Regenerate the selected panel once through the edit endpoint using that same canonical reference and original scene prompt. This is the fifth planned image output and must be separately costed/approved as specified in the plan.
6. A manual retry is permitted only for a recorded failed request when explicitly approved using the CLI approval flag, budgeted, and entered in the ledger. Do not retry automatically. Never proceed after unknown/irreconcilable usage.
7. Store images locally, reviewers score outputs, reconcile billed spend, and stop. Do not upload to Supabase. The single-explorer run does not establish multi-character consistency; explorer/creature identity and interaction remain a separate future evaluation.

## F. Security, privacy, and data handling

- The API docs state API data is not used to train/improve OpenAI models unless the customer explicitly opts in. Default abuse-monitoring retention can be up to 30 days; endpoint application-state retention differs. Confirm the organization/project settings and any approved retention control before sending synthetic content. [Data controls](https://developers.openai.com/api/docs/guides/your-data) (verified 2026-11-27).
- The official data-controls table lists `/v1/responses` with no training use, up to 30 days abuse-monitoring retention, and application-state behavior affected by request `store` and organization controls. It lists `/v1/images/generations` and `/v1/images/edits` with no training use, up to 30 days abuse-monitoring retention, no application-state retention, and Zero Data Retention eligibility subject to limitations. `store: false` is recommended for Responses, but it does not itself prove that abuse-monitoring logs are disabled. ZDR/MAM enrollment and eligibility are **UNVERIFIED** for this account.
- Use only the fixed synthetic story and generated explorer reference. Do not transmit real user stories, private images, credentials, or Supabase data.
- Keep the API key backend-only. Never use `SUPABASE_SERVICE_ROLE_KEY` for OpenAI. Do not print request headers, API keys, authorization failures verbatim, or raw exception bodies.
- Keep all evaluation image artifacts on a restricted local path and out of Supabase Storage. Delete local outputs according to the team’s retention decision after reviewer scoring.
- OpenAI documents model/API behavior, not this project’s API-account rights, invoice settings, or a guarantee of suitable performance on Roman Urdu/Urdu dialogue. Those remain account checks or experiment outcomes.

## Compatibility findings and required decisions

| Finding | Effect | Smallest action before implementation |
|---|---|---|
| Text model, endpoint, Structured Outputs, max output and usage fields are documented | Core six-call generation can use Responses API | Adapter uses strict `text.format` and checks refusals/incomplete results. |
| Responses has `max_output_tokens`, but no `max_input_tokens` create field | Local byte-size heuristic does not provide an exact token ceiling | Treat observed `usage.input_tokens` as authoritative after each response; no token-count endpoint call is made. |
| Token-count endpoint billing status is not stated in official endpoint/pricing documentation | The controlled estimate excludes any potential charge | Keep billing **UNVERIFIED**; adapter does not call it. |
| Former open-ended `style_config` was incompatible with strict Structured Outputs | Evaluation now uses a closed Pydantic model and matching generated schema | Enforce all keys required and nullable, `extra="forbid"`, and cross-field constraints locally. |
| Image edit size limit varies by transport; the multipart 50 MB file limit is not explicitly attached to 2.6 in the listed model scope, JSON only states a 20,971,520-character `image_url` maxLength, and markup has its own 50 MB limit | Do not conflate markup annotation limit with ordinary image-reference limits | Treat general 2.6 reference-file size limits as **UNVERIFIED**; keep evaluation references small and validate endpoint constraints before execution. |
| Image edits accept reference input but identity consistency is not assured | A valid request does not establish panel-to-panel character consistency | Execute the plan’s controlled evaluation; do not infer results from feature support. |
| GPT-6 Luna pricing differs by processing mode | `$2.82390` estimate uses Standard processing | Use $0.10/$0.50 Standard; $0.05/$0.25 is Batch/Flex (50% of Standard), and Fast is 2x Standard. |
| Reference-image input token usage is returned after the image call; no input-token ceiling was found for `/v1/images/edits` | A before-call image reference cost is an estimate; the $2.50 reserve is not a hard per-experiment cap | Use conservative estimate and stop/reconcile between every call; acknowledge residual overrun uncertainty. |
| Model availability and GPT Image organization verification are account-specific | Public docs do not prove the project can spend against these models | Verify API project access and image organization verification manually before any paid request. |
| Multilingual model support does not promise Roman Urdu or Urdu-script comic quality | Language quality remains unknown | Preserve the existing human scoring matrix; do not claim a pass before evaluation. |

## Official documentation consulted

All pages below are OpenAI API documentation and were checked 2026-11-27.

| Topic | Official source |
|---|---|
| Text model ID, endpoints, max output, features, rates, rate-limit tiers | [GPT-6 Luna model page](https://developers.openai.com/api/docs/models/gpt-6-luna) |
| Responses create fields, output cap, JSON Schema, response usage | [Create a model response API reference](https://developers.openai.com/api/reference/resources/responses/methods/create) |
| Strict JSON Schema usage and limitations | [Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs) |
| Exact request input-token counter and response shape | [Token-counting guide](https://developers.openai.com/api/docs/guides/token-counting), [input-token count API reference](https://developers.openai.com/api/reference/resources/responses/subresources/input_tokens/methods/count) |
| Image model ID and endpoint availability | [GPT-Image-2.6 Sunburst model page](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst) |
| Text-to-image request, formats, size/quality, output and usage | [Create image API reference](https://developers.openai.com/api/reference/resources/images/methods/generate) |
| Reference/edit input constraints and supported model | [Create image edit API reference](https://developers.openai.com/api/reference/resources/images/methods/edit) |
| GPT Image output calculator and reference behavior notes | [Image-generation guide](https://developers.openai.com/api/docs/guides/image-generation) |
| Standard prices | [OpenAI API pricing](https://developers.openai.com/api/docs/pricing) |
| Data training, retention, and endpoint controls | [Data controls guide](https://developers.openai.com/api/docs/guides/your-data) |
| Rate headers and tiers | [Rate limits guide](https://developers.openai.com/api/docs/guides/rate-limits) |
| Error object and status handling | [Error codes guide](https://developers.openai.com/api/docs/guides/error-codes) |

## Remaining blockers before paid live evaluation

- **Input-token preflight billing:** official documentation defines the count endpoint and response but does not explicitly confirm whether it is billable. Keep billing **UNVERIFIED**; the adapter avoids this endpoint and uses only an approximate local byte-size heuristic, not an exact token limit.
- **Image-reference cost uncertainty:** reference-image input tokens vary, and no request-level input-token cap was verified. The existing `$2.50` reserve is an estimate, not a guaranteed maximum.
- **API access and image organization verification:** confirm account access to both exact model IDs and complete any required image-model organization verification.
- **API billing readiness:** confirm the API project has an active billing arrangement and can make the approved evaluation requests. No API credentials or live calls were used for this research.
- **Approved budget and accounting:** the $30 total authorization is enforced locally, but request estimates are not guaranteed caps; provider billing reconciliation remains necessary, particularly when returned usage is missing or reference-image usage exceeds its allowance.
