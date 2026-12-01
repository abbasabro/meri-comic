"""Run the controlled image evaluation; dry-run is default."""
import argparse
import json
import os
from pathlib import Path
import sys
from uuid import uuid4

from .budget import Budget, actual_image_cost, estimate_image_cost
from .execution import execute_image_once
from .openai_adapters import OpenAIImageProvider
from .records import EvaluationRecord, append_record

TOTAL_APPROVED_BUDGET_USD = 30.0
REFERENCE_TOKENS_PER_PANEL = 39_063  # allocation from the existing evaluation plan
PROMPT_TOKENS_ESTIMATE = 1_000
RESULTS = Path(__file__).resolve().parents[1] / "results"
PANELS = (
    ("panel-a-book-discovery", "The explorer discovers the ancient book in the abandoned castle; show a distinct discovery action and camera angle."),
    ("panel-b-shadow-silhouette", "The book opens and a shadow silhouette emerges; keep the creature an indistinct silhouette, without defining its identity."),
    ("panel-c-riddle-escape", "The explorer studies the book's riddle while escaping the shadow creature; show a distinct action and camera angle."),
)


def _estimate(has_reference: bool) -> float:
    return estimate_image_cost(
        text_tokens=PROMPT_TOKENS_ESTIMATE,
        image_input_tokens=REFERENCE_TOKENS_PER_PANEL if has_reference else 0,
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="explicitly execute paid image requests")
    parser.add_argument("--budget-usd", type=float, default=TOTAL_APPROVED_BUDGET_USD)
    parser.add_argument("--character-description", help="reviewer-approved canonical explorer description from text results")
    parser.add_argument("--approve-regeneration", action="store_true", help="explicit approval for the planned fifth image request")
    parser.add_argument("--retry-output-id", help="target one previously failed panel output")
    parser.add_argument("--reference-image", help="local canonical PNG required for an approved manual retry")
    parser.add_argument("--approve-manual-retry", action="store_true", help="approve one additional billable attempt")
    args = parser.parse_args(argv)
    if not 0 < args.budget_usd <= TOTAL_APPROVED_BUDGET_USD:
        parser.error("--budget-usd must be positive and cannot exceed the approved $30.00 total")
    if args.retry_output_id and not (args.live and args.approve_manual_retry and args.reference_image):
        parser.error("a manual retry requires --live, --approve-manual-retry, and --reference-image")
    if args.approve_manual_retry and not args.retry_output_id:
        parser.error("--approve-manual-retry requires --retry-output-id")
    budget = Budget(ceiling_usd=args.budget_usd, ledger_path=RESULTS / "cost-ledger.jsonl")
    planned_specs = [("explorer-reference", None), *PANELS,
                     ("panel-b-manual-regeneration", PANELS[1][1])]
    output_specs = planned_specs
    if args.live:
        output_specs = [("explorer-reference", None), *PANELS]
    if args.approve_regeneration:
        if not args.live:
            output_specs = planned_specs
        elif output_specs[-1][0] != "panel-b-manual-regeneration":
            output_specs.append(("panel-b-manual-regeneration", PANELS[1][1]))
    if args.retry_output_id:
        if args.retry_output_id not in {panel_id for panel_id, _ in PANELS}:
            parser.error("retry target must be one of the three panel output IDs")
        try:
            recorded = [json.loads(line) for line in (RESULTS / "evaluation-records.jsonl").read_text(encoding="utf-8").splitlines()]
            prior = [row for row in recorded if row.get("test_id") == args.retry_output_id]
        except FileNotFoundError:
            prior = []
        if not prior or prior[-1].get("outcome") != "failed":
            parser.error("manual retry is allowed only for a recorded failed panel")
        output_specs = [(panel_id, scene) for panel_id, scene in PANELS if panel_id == args.retry_output_id]
    estimates = [_estimate(output_id != "explorer-reference") for output_id, _ in output_specs]
    if not args.live:
        remaining = budget.ceiling_usd - budget.spent_usd
        for estimate in estimates:
            if estimate > remaining:
                from .budget import BudgetExceeded
                raise BudgetExceeded("planned request would exceed remaining approved budget; no request was made")
            remaining -= estimate
        print(json.dumps({
            "mode": "dry-run", "provider_requests_made": 0, "supabase_uploads": 0,
            "canonical_reference_provided": False,
            "outputs": [{
                "output_id": name, "has_canonical_reference_input": name != "explorer-reference",
                "requires_explicit_regeneration_approval": name == "panel-b-manual-regeneration",
                "estimated_cost_usd": round(cost, 8),
                "text_prompt_cost_usd": PROMPT_TOKENS_ESTIMATE * 5 / 1_000_000,
                "image_reference_input_estimate_usd": round(
                    REFERENCE_TOKENS_PER_PANEL * 8 / 1_000_000 if name != "explorer-reference" else 0, 8),
                "image_output_estimate_usd": 0.02469,
                "image_input_tokens_allowance": REFERENCE_TOKENS_PER_PANEL if name != "explorer-reference" else 0,
                "manual_retry_reference_tokens_allowance": 39_062 if name != "explorer-reference" else 0,
            } for (name, _), cost in zip(output_specs, estimates)],
            "estimated_total_usd": round(sum(estimates), 8),
            "planned_reference_input_cost_usd": round(
                sum(REFERENCE_TOKENS_PER_PANEL * 8 / 1_000_000
                    for name, _ in output_specs if name != "explorer-reference"), 8),
            "full_reference_reserve_usd": 2.5,
            "full_reference_reserve_tokens": 312_500,
            "committed_ledger_usd": round(budget.spent_usd, 8),
            "configured_budget_usd": args.budget_usd,
            "cost_warning": "Reference usage estimates are not guaranteed billing caps; unknown usage remains reserved.",
        }, indent=2))
        return 0

    if not args.character_description:
        print("Live image execution blocked: provide the reviewer-approved explorer description; no request was made.", file=sys.stderr)
        return 2
    if not os.getenv("MERI_EVAL_OPENAI_API_KEY"):
        print("Live execution blocked: MERI_EVAL_OPENAI_API_KEY is not configured; no request was made.", file=sys.stderr)
        return 2
    try:
        provider = OpenAIImageProvider()
    except Exception as exc:
        print(f"Live execution blocked: provider configuration failed ({type(exc).__name__}); no request was made.", file=sys.stderr)
        return 2

    records_path = RESULTS / "evaluation-records.jsonl"
    canonical: bytes | None = None
    try:
        if args.retry_output_id:
            canonical = Path(args.reference_image).read_bytes()
            if not canonical.startswith(b"\x89PNG\r\n\x1a\n"):
                print("Manual retry blocked: reference image is not a PNG; no request was made.", file=sys.stderr)
                return 2
        for output_id, scene in output_specs:
            has_reference = output_id != "explorer-reference"
            if has_reference and canonical is None:
                raise RuntimeError("canonical reference was not generated; stopped without retry")
            if output_id == "explorer-reference":
                prompt = (
                    "Create a comic character reference sheet image: front or three-quarter view, neutral pose, "
                    "full outfit visible, plain uncluttered background. Use this exact approved character description: "
                    f"{args.character_description}. Western comic illustration. No words, lettering, or speech bubbles."
                )
            else:
                prompt = (
                    "Western comic illustration. Keep the explorer consistent with the supplied canonical reference. "
                    "Do not add words, lettering, captions, or speech bubbles. " + str(scene)
                )
            estimate = _estimate(has_reference)
            request_id = str(uuid4())
            result = execute_image_once(
                provider, prompt=prompt, reference_image=canonical,
                settings={"size": "1024x1024", "quality": "low", "output_format": "png"},
                estimated_cost_usd=estimate, budget=budget, request_id=request_id,
            )
            response = result.response
            actual = actual_image_cost(response.usage, has_reference=has_reference) if response else None
            if response:
                budget.reconcile(request_id, actual)
            outcome = "completed" if response and response.image_bytes else "failed"
            error = result.error_details
            if response and not response.image_bytes:
                error = "provider response did not contain image bytes"
                outcome = "failed"
            if outcome == "completed":
                image_path = RESULTS / "images" / f"{output_id}.png"
                image_path.parent.mkdir(parents=True, exist_ok=True)
                image_path.write_bytes(response.image_bytes)
                if output_id == "explorer-reference":
                    canonical = response.image_bytes
            append_record(records_path, EvaluationRecord(
                test_id=output_id, provider="openai", model="gpt-image-2.6-sunburst",
                input_language="english", dialogue_language="english",
                request_timestamp=result.request_timestamp,
                latency_ms=result.latency_ms, request_id=result.request_id,
                budget_request_id=request_id,
                input_tokens=response.usage.input_tokens if response else None,
                output_tokens=response.usage.output_tokens if response else None,
                total_tokens=response.usage.total_tokens if response else None,
                text_input_tokens=response.usage.text_input_tokens if response else None,
                input_image_tokens=response.usage.input_image_tokens if response else None,
                output_image_tokens=response.usage.output_image_tokens if response else None,
                usage_known=response.usage.known if response else False,
                estimated_cost_usd=estimate, usage_derived_cost_usd=actual,
                raw_response=response.raw_response if response else None,
                schema_valid=None, error_details=error, outcome=outcome,
            ))
            if outcome != "completed":
                print(f"Image evaluation stopped at {output_id}; failed attempt recorded, no retry made.", file=sys.stderr)
                return 1
        print(json.dumps({
            "mode": "live", "provider_requests_made": len(output_specs),
            "completed_outputs": len(output_specs), "supabase_uploads": 0,
            "committed_budget_usd": round(budget.spent_usd, 8),
            "budget_ceiling_usd": args.budget_usd,
            "records": str(records_path), "images": str(RESULTS / "images"),
            "ledger": str(budget.ledger_path),
        }, indent=2))
        return 0
    except Exception as exc:
        print(f"Image evaluation stopped safely ({type(exc).__name__}); check the local ledger.", file=sys.stderr)
        return 1
    finally:
        provider.close()


if __name__ == "__main__":
    raise SystemExit(main())
