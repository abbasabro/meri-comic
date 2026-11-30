# Meri Comic AI Quality Evaluation Plan

**Status:** Proposed; documentation only  
**Candidates:** OpenAI GPT-6 Luna (text) and GPT-Image-2.6 Sunburst (images)  
**Pricing reference date:** 2026-11-27  
**Paid-call status:** No calls have been made. Each paid run requires explicit approval.

This plan evaluates whether the provisional providers meet Meri Comic’s story, multilingual, storyboard, character-consistency, and cost needs. Passing a vendor feature checklist is not enough: outputs must pass the rubric below. No provider is approved for production by this document.

## 1. Evaluation boundaries

- Use synthetic story content and generated test characters only. Do not upload real user stories, personal data, or private reference images.
- Keep the experiment small: one story, six required text API requests (the full 2 × 3 input/dialogue matrix below), and a five-image visual sequence (one reference, three panels, one panel regeneration). Urdu-script *input* and the 5-page scaling case are separate optional add-ons, not part of the six required calls.
- Do not run automatically. Obtain explicit approval immediately before each paid API experiment, with provider, model, request count, settings, estimated spend, and data handling stated.
- Do not configure automatic retries. A failed request still counts toward experiment spend and must be recorded.
- This evaluation does not implement provider adapters, generation routes, storage uploads, credits, or database changes.

## 2. Fixed test story and language cases

Use the exact English source below in every English-input test:

> A young explorer discovers a mysterious ancient book inside an abandoned castle. When the book opens, a shadow creature emerges. The explorer must solve the book's riddle to escape.

Use this fixed Roman Urdu rendering for Roman Urdu input. It preserves the same three story beats and should not be silently changed between runs:

> Ek jawan mohaqqiq ko ek veeran qile ke andar ek pur-asrar qadeem kitaab milti hai. Jab kitaab khulti hai, to us mein se saaye ki ek makhlooq nikalti hai. Bachne ke liye mohaqqiq ko kitaab ki paheli hal karni hoti hai.

Optional Urdu-script input:

> ایک نوجوان مہم جو کو ایک ویران قلعے کے اندر ایک پراسرار قدیم کتاب ملتی ہے۔ جب کتاب کھلتی ہے تو اس میں سے سائے کی ایک مخلوق نکلتی ہے۔ بچنے کے لیے مہم جو کو کتاب کی پہیلی حل کرنی ہوتی ہے۔

The **required text run is exactly six API requests**, one request per row below. Each request uses the fixed story in the named input language and requests the named dialogue language. This distinguishes source-language understanding from dialogue-language generation.

| Required request | Input language | Dialogue language |
|---:|---|---|
| 1 | English | English |
| 2 | English | Roman Urdu |
| 3 | English | Urdu script |
| 4 | Roman Urdu | English |
| 5 | Roman Urdu | Roman Urdu |
| 6 | Roman Urdu | Urdu script |

Each of the six requests returns refinement, character extraction, and the 3-page × 3-panel storyboard under the same schema contract. Do not multiply this six-call matrix by storyboard size.

**Optional Urdu-script input test:** If a fluent Urdu reviewer is available, add exactly three more text requests using the Urdu-script story above, respectively requesting English, Roman Urdu, and Urdu-script dialogue. These remain optional and are not included in the six required requests or the $2.82390 core estimate. Otherwise mark Urdu-script input as not tested; the required Urdu-script *dialogue* cases still run.

**Separate 5-page scaling test:** After the six required calls are scored, optionally make exactly one additional text-only storyboard request using English input and English dialogue, with 5 pages × 4 panels (20 panels). It is a scale test, not a second set of six requests, and is excluded from the initial cost estimate. Give this larger response its own token limit and cost estimate and obtain explicit approval before calling it.

Use fixed comic settings for the main comparison: **3 pages, 3 panels per page (9 panels total), fantasy, western comic, LTR**. If evaluating the upper supported size, use a separate text-only storyboard case with **5 pages and 4 panels per page (20 panels total)**. Do not generate all 20 images in the initial experiment.

## 3. Text evaluation protocol

### 3.1 Requests

For each of the six required input/dialogue combinations, make one text API request that returns:

1. **Refinement:** a clearer, comic-ready retelling that preserves the source’s characters, setting, discovery, creature reveal, riddle, and escape objective. Do not add a different resolution or contradict the source. Return the original story unchanged in a separate field.
2. **Characters:** extract the explorer and shadow creature, assigning the closest existing role enum (`protagonist`, `antagonist`, or `supporting`). Give stable appearance, hair, eyes, clothing, distinctive features, personality, and abilities. Mark unspecified attributes as unknown/unspecified instead of inventing facts as if they were in the source. Creative proposals may be included separately and labelled as proposals.
3. **Storyboard:** produce the fixed 3-page × 3-panel plan only. Each panel must have an ordered number, visual scene description, participating character names, and camera/composition direction. Include dialogue/narration/caption elements as structured data, with dialogue language explicitly set by the test case. The 5-page × 4-panel scale case is the separate optional request defined in §2.
4. **Consistency note:** include a brief machine-readable validation summary only if it can be supported by the generated content. The independent rubric review remains authoritative.

### 3.2 Evaluation-only schema contract

There is not yet a confirmed storyboard-generation Pydantic schema in the application. For this evaluation, define a temporary contract in the plan/run harness and validate it with Pydantic before scoring. Do not claim that it is an existing application schema. Keep the output compatible with current database limits and enum names:

```json
{
  "title": "string",
  "original_story": "string (exact input, unchanged)",
  "refined_story": "string",
  "input_language": "english | roman_urdu | urdu_script",
  "dialogue_language": "english | roman_urdu | urdu_script",
  "characters": [
    {
      "name": "string",
      "role": "protagonist | antagonist | supporting",
      "appearance": "string or null",
      "hair": "string or null",
      "eyes": "string or null",
      "clothing": "string or null",
      "distinctive_features": "string or null",
      "personality": "string or null",
      "abilities": "string or null"
    }
  ],
  "pages": [
    {
      "page_number": 1,
      "panels": [
        {
          "panel_number": 1,
          "scene_description": "string",
          "character_names": ["string"],
          "camera_and_composition": "string",
          "text_elements": [
            {
              "element_type": "speech_bubble | narration | caption",
              "character_name": "string or null",
              "content": "string",
              "reading_order": 1,
              "style_config": {
                "shot_type": null,
                "camera_angle": null,
                "lighting": null,
                "mood": null,
                "color_palette": null
              }
            }
          ]
        }
      ]
    }
  ]
}
```

`original_story` must equal the exact test input byte-for-byte/codepoint-for-codepoint after JSON decoding; it must not be translated, normalized, corrected, or replaced by `refined_story`. Keep it in its own field throughout evaluation. `style_config` is a closed object: all five fields shown are required and nullable, with only the enumerated values allowed by the Pydantic contract. Validate exact page count and panels per page, contiguous 1-based ordering, known character references, non-empty required text, and only supported database enum values. Pydantic validation must reject missing required fields, wrong types, extra fields, invalid enums, and 2/6 boundary violations. Use the current repository schemas and [Supabase schema reference](./supabase-schema-reference.md) as constraints; do not change the database for this experiment.

### 3.3 Per-request limits

Set hard limits on every text API request. For each of the six required calls, allow at most **2,500 input tokens** (including system instructions, schema, and story) and **4,000 output tokens**. Set the provider's corresponding maximum-output-token parameter; also reject/record any response that is truncated or reports output at the limit. Do not silently continue generation in another request. These same limits apply to each optional Urdu-input call. For the separate 5-page scale request, use at most **2,500 input / 12,000 output tokens** and calculate its cost separately before approval. If the provider cannot enforce an equivalent output limit, do not run until an equivalent hard request bound is available.

### 3.4 Text scoring

Two reviewers should independently score each applicable dimension from **0 to 4**. Use the mean score; reconcile any dimension where reviewer scores differ by more than one point. Record examples and exact failure locations.

| Dimension | 0 | 2 | 4 |
|---|---|---|---|
| Meaning preservation | Replaces or contradicts core events/objective | Main arc remains but a key fact is changed/omitted | Preserves discovery, abandoned castle, book, creature, riddle, and escape objective without contradiction |
| Narrative coherence | Events are incoherent or impossible to follow | Understandable with a gap or weak transition | Clear setup, escalation, and resolution/cliffhanger across the pages |
| Character continuity | Identity/role changes or character disappears without reason | Some stable traits, with contradictions or unclear motivations | Stable identities, roles, motives, and attributes across all panels |
| Panel visualizability | Abstract, unillustratable, or unrelated scenes | Some drawable panels but vague/repetitive composition | Every panel has concrete action, setting, subjects, and useful camera/composition direction |
| Dialogue quality | Wrong language, unintelligible, or unrelated | Understandable but awkward, repetitive, or weakly attributed | Natural, concise, correctly attributed dialogue appropriate to the requested language and scene |
| Language fidelity | Wrong script/language or meaning lost | Mostly correct with notable language/script errors | Fluent target language/script and preserves the source meaning |

Schema validity is a hard gate, not a subjective score: record exact JSON parse/Pydantic pass or fail. Also record the number and percentage of valid fields/panels after any non-paid local validation. Do not repair outputs manually before recording raw validity.

**Text pass criteria:**

- Pydantic validation passes on the first response for each required case (English and Roman Urdu) and the optional Urdu-script case if run.
- No critical meaning-preservation or language-fidelity failure (no score below 3 in either dimension).
- Mean score is at least **3.0/4** for each other dimension and at least **3.25/4 overall** across reviewers and required cases.
- 3 × 3 and 5 × 4 plans satisfy the requested exact panel counts and have no duplicate/missing sequence numbers.
- No unsupported character references, invalid text-element types, or dialogue in the wrong requested language.

## 4. Image evaluation protocol

Do this only after the text plan is approved by the reviewers. Extract one canonical character reference from it and freeze the visual attributes before image generation. Use the same image model/version, quality, dimensions, art-style prompt, character description, and reference image for every image request. Keep prompts and settings in the evaluation log.

1. Generate **one character reference image** for the explorer (front/three-quarter view, neutral pose, full outfit visible, plain uncluttered background). If image cost permits, use one character only in this controlled test. Do not include dialogue or lettering in the artwork.
2. Generate **three different panels** using that same reference: (a) discovery of the book in the castle, (b) a non-characterized shadow silhouette emerges when the book opens, and (c) the explorer studies the riddle while escaping the creature. Each panel has a distinct camera angle and action; keep the explorer’s stable attributes and western-comic art direction constant. Do not create or score a canonical creature identity in this initial single-explorer test.
3. Select one panel before seeing outputs (recommended: panel b). Regenerate that panel once, using the same canonical character reference, same model and settings, and the original scene description. Record it as an additional paid attempt, not a free retry.
4. Save outputs locally for reviewer comparison. Do not upload them to Supabase during this provider-quality test.

Score all four panels independently by two reviewers on a 0–4 scale:

| Dimension | 0 | 2 | 4 |
|---|---|---|---|
| Character identity | Clearly a different person/creature | Recognizable but notable facial/body drift | Same identifiable character across reference and panels |
| Hair, face, clothing, distinguishing features | Most anchors missing or contradictory | Some anchors match; one or more important changes | Agreed anchors remain visibly consistent, including outfit and distinguishing feature |
| Scene accuracy | Wrong scene/action | Main subject present but an important story beat is absent/unclear | Depicts the assigned panel’s action, setting, and character participation accurately |
| Art-style consistency | Style materially changes | Some style drift | Line weight, color treatment, and comic rendering are consistent across all outputs |
| Composition/readability | Unreadable or unusable framing | Understandable but cluttered/weak hierarchy | Clear focal point, readable action, and useful framing for a comic panel |
| Editor usability | Corrupt, blank, or unusable dimensions/content | Usable only after substantial correction | Usable as panel artwork without embedded dialogue and with no blocking visual defect |

Review the panel regeneration separately: did it preserve the same identity and style while changing/reproducing the intended panel? Do not count a high average as success if the regenerated panel or any main panel has a critical defect.

**Image pass criteria:**

- Mean score at least **3.0/4** in each dimension and **3.25/4 overall**.
- Character identity and anchor scores are at least 3 for all three distinct panels and the regenerated panel; no material hair/face/clothing contradiction.
- Scene accuracy and editor usability are at least 3 for every panel.
- The regenerated panel remains recognizably the same character and style; record any loss of composition or detail.
- No words or dialogue are baked into the art. Text will be rendered separately by the application.

Reference-image support is only a capability; these scores determine whether it works adequately for Meri Comic.

**Scope limitation:** this experiment tests consistency of one canonical explorer across scenes and one regeneration only. It does **not** demonstrate multi-character consistency, nor does the shadow silhouette test whether a creature retains a stable identity. A future evaluation must create a canonical shadow-creature reference and test panels containing both explorer and creature together, each separately, and across changed poses/camera angles. Include scenes with multiple characters interacting and score identity, relative appearance, clothing/features, placement, and regeneration for each character independently.

## 5. Cost measurement and log

### 5.1 Current official price references

For GPT-6 Luna, the official model page currently lists **$0.10 per million input tokens** and **$0.50 per million output tokens**. For GPT-Image-2.6 Sunburst, the model page lists **$5/M text input tokens, $8/M image input tokens, and $30/M image output tokens**. The official image-generation calculator estimates a **1024 × 1024 low-quality** output at **823 image output tokens / $0.02469**, excluding text input, image input, and streamed partial images. See [GPT-6 Luna pricing](https://developers.openai.com/api/docs/models/gpt-6-luna), [GPT-Image-2.6 Sunburst pricing](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst), and the [image-generation cost calculator](https://developers.openai.com/api/docs/guides/image-generation#calculating-costs).

These are published rates and a provider estimate, not a promise of the billed amount. Recheck official prices on the day of execution. The image calculator’s default is square low quality; comic-panel aspect ratios, quality, actual output tokens, and reference-image input tokens can change cost. Record input-image tokens and billed cost from the provider response/dashboard where available. Do not infer image-reference cost from output-image cost.

### 5.2 Experiment cost ledger

Create one row per request, including failures and regeneration:

| Field | Record |
|---|---|
| Request ID / sequence | Local evaluation ID; do not put user identifiers in the log |
| Provider and exact model ID | Exact ID returned/configured for the call; no aliases such as “latest” in the record |
| Request purpose | Refinement, storyboard, character reference, panel 1–3, or regeneration |
| Input case | English, Roman Urdu, or Urdu script; dialogue language; do not copy private user content |
| Input usage | Text input tokens, image input tokens, cached tokens if applicable |
| Output usage | Text output tokens, image output tokens, image count |
| Image settings | Width × height, quality, format, reference count, any supported detail setting |
| Result | Success/failure, latency, schema pass, rubric scores; sanitized error category |
| Cost | Official rate × actual usage; actual billed amount separately if provider reports it |
| Retry/regeneration | Parent request ID and whether it was a failed attempt or intentional regeneration |

Track three totals separately: **(1) estimate before approval, (2) usage-derived estimate after the response, and (3) actual billed amount**. Never describe (1) or (2) as actual billing. Include failed attempts in total spend. If provider billing does not expose per-request cost, record it as unavailable and reconcile the account balance before any next paid batch.

## 6. Budget controls and approval gate

The total approved API spending budget for remaining development and evaluation is **USD $30.00**. This is a hard authorization ceiling, not a target to spend. The initial controlled experiment should use only the estimate needed for its requests. The following planning envelope is unchanged and assumes one manually approved, billable retry for every required text and image request; it assumes all attempts are charged at their token/output limits, even if they fail:

| Cost component | Conservative calculation | Planning estimate |
|---|---|---:|
| Required text requests, including one retry each | 12 attempts × [(2,500 input × $0.10/M) + (4,000 output × $0.50/M)] | $0.02700 |
| Image output, including one retry for each of five planned outputs | 10 attempts × $0.02469 (1024 × 1024 low-quality output estimate) | $0.24690 |
| Image-model text prompts | 10 attempts × 1,000 input tokens × $5/M | $0.05000 |
| Image-reference input allowance | Reserve equivalent to 312,500 image input tokens × $8/M across all attempts | $2.50000 |
| **Planned experiment estimate** | Includes five planned images, retries, bounded text, and reference-input reserve | **$2.82390** |
| **Unallocated authorized budget** | $30.00 − $2.82390 | **$27.17610** |

**Budget decision:** the $2.82390 is an estimate, not a guaranteed maximum. The $2.50 reference allocation corresponds to 312,500 billable image-input tokens, but it does not predict actual reference usage. Reserve the estimate before each call, reconcile usage after each response, and stop before another request if its estimate would exceed remaining authorization. Do not spend the $30 merely because it is available, and do not increase the $30 authorization without explicit approval.

This calculation excludes the optional three Urdu-script-input calls and the separate 5-page scaling request. Estimate and approve either add-on separately. The six text calls each have hard input/output limits in §3.3; optional Urdu-input calls use the same limits. For a retry, reuse the same limit and count it as another request. If the provider cannot enforce the specified maximum output, do not run that call.

Controls:

- Ask for explicit user approval before the first paid request and before any later request whose aggregate estimated ceiling exceeds the approved amount. Approval must identify provider/model, request count, settings, data handling, and maximum spend.
- Configure a provider spending cap/alert if available; treat it as a secondary guard, not a substitute for a local request-count and cost ledger.
- Limit the first image run to one reference + three panels + one regeneration. Disable automatic retries and streaming/partial images. The cost envelope allows at most one **manual** retry per planned request only if it is already included in the approval; stop after that.
- After the first run, report actual usage, estimate/billed reconciliation, quality scores, and remaining budget. Do not automatically proceed to high quality, more stories, the 5 × 4 image set, or a second provider.
- Stop immediately if estimated spend reaches the approved cap, if billing cannot be reconciled, or if provider data terms are not acceptable for the synthetic evaluation.

## 7. Provider decision criteria

Evaluate text and image providers independently. A low price or reference-image feature alone is not a pass.

**Text provider passes** only if all text pass criteria in §3.4 are met; all six required combinations are complete; optional Urdu-script-input results are explicitly recorded as run or not run; and the observed usage-derived cost is within the approved budget. If candidates are close, prefer the one with higher meaning-preservation, language-fidelity, and schema pass performance, then compare cost and latency.

**Image provider passes** only if all image pass criteria in §4 are met; the reference workflow can be called through the documented API; failures and regeneration remain within the approved cap; and current data/commercial terms are acceptable for sending synthetic test assets. A provider that fails identity or usability gates is rejected even if it is cheaper or supports references.

**Overall decision:** select the initial stack only when one text provider and one image provider independently pass and the combined estimated/billed experiment cost is reconciled. If either fails, record the failure and evaluate one alternative provider only after separate approval. Do not start production generation from this experiment alone.

## 8. Manual execution checklist

- [ ] Review this plan and confirm the approved $30 total authorization. This is a hard ceiling, not a target to spend.
- [ ] Recheck official model IDs, pricing, account availability, data terms, and billing controls on execution day.
- [ ] Confirm the selected account’s data-use and retention settings; use only the fixed synthetic story and generated reference art.
- [ ] Prepare exactly six required text requests: English input × three dialogue languages, and Roman Urdu input × three dialogue languages. Keep Urdu-script input (three additional calls) and the single 5-page storyboard call optional and separate.
- [ ] Prepare the evaluation-only Pydantic schema and rubric sheets; verify they use current supported enums and 1–5 page / 2–6 panel bounds.
- [ ] Calculate text, image-output, image-reference-input, and failure/retry costs for the exact settings against the approved $30.00 total; stop before any request that would exceed the remaining authorization.
- [ ] Request explicit approval for the provider/model, request count, settings, data handling, and maximum spend before making any paid call.
- [ ] Run only the six approved required text requests and five-image sequence; record every request, failure, and regeneration in the ledger.
- [ ] Have two reviewers score outputs independently, reconcile material scoring differences, and record pass/fail evidence.
- [ ] Reconcile estimated usage with actual billed cost, stop at the approved cap, and present the results before requesting any next experiment.
- [ ] Do not treat the single-explorer result as evidence of multi-character consistency; plan a separate explorer-plus-creature reference and interaction evaluation.
