"""Run the fixed text evaluation; dry-run is default and live calls are opt-in."""
import argparse
import json
import os
from pathlib import Path
import sys
from uuid import uuid4

from ..schemas.storyboard import validate_case_storyboard
from .budget import Budget, actual_text_cost, estimate_text_cost
from .cases import REQUIRED_TEXT_CASES
from .execution import execute_text_once
from .openai_adapters import OpenAITextProvider
from .records import EvaluationRecord, append_record

INPUT_LIMIT = 2_500
OUTPUT_LIMIT = 4_000
TOTAL_APPROVED_BUDGET_USD = 10.0
RESULTS = Path(__file__).resolve().parents[1] / "results"
PROMPT_PATH = Path(__file__).resolve().parents[1] / "prompts" / "text_storyboard.md"


def _prompt(case) -> str:
    template = PROMPT_PATH.read_text(encoding="utf-8")
    prompt = template.split("```text\n", 1)[1].split("\n```", 1)[0]
    return prompt.format(
        input_language=case.input_language.value,
        dialogue_language=case.dialogue_language.value,
        original_story=case.original_story,
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="explicitly execute paid provider requests")
    parser.add_argument("--budget-usd", type=float, default=TOTAL_APPROVED_BUDGET_USD)
    parser.add_argument("--retry-test-id", help="target one previously failed required case")
    parser.add_argument("--approve-manual-retry", action="store_true", help="approve one additional billable attempt")
    args = parser.parse_args(argv)
    if not 0 < args.budget_usd <= TOTAL_APPROVED_BUDGET_USD:
        parser.error("--budget-usd must be positive and cannot exceed the approved $30.00 total")
    budget = Budget(ceiling_usd=args.budget_usd, ledger_path=RESULTS / "cost-ledger.jsonl")
    if args.retry_test_id and not (args.live and args.approve_manual_retry):
        parser.error("a manual retry requires --live and --approve-manual-retry")
    if args.approve_manual_retry and not args.retry_test_id:
        parser.error("--approve-manual-retry requires --retry-test-id")
    cases_to_run = list(REQUIRED_TEXT_CASES)
    if args.retry_test_id:
        cases_to_run = [case for case in cases_to_run if case.test_id == args.retry_test_id]
        if not cases_to_run:
            parser.error("retry target is not one of the six required test IDs")
        records_path = RESULTS / "evaluation-records.jsonl"
        try:
            latest = [json.loads(line) for line in records_path.read_text(encoding="utf-8").splitlines()
                      if json.loads(line).get("test_id") == args.retry_test_id]
        except FileNotFoundError:
            latest = []
        if not latest or latest[-1].get("outcome") != "failed":
            parser.error("manual retry is allowed only for a recorded failed case")
    estimates = [estimate_text_cost(INPUT_LIMIT, OUTPUT_LIMIT) for _ in cases_to_run]
    if not args.live:
        for index, estimate in enumerate(estimates):
            budget.authorize_estimate(estimate)
        print(json.dumps({
            "mode": "dry-run", "provider_requests_made": 0,
            "cases": [{
                "test_id": case.test_id,
                "input_language": case.input_language.value,
                "dialogue_language": case.dialogue_language.value,
                "input_token_limit": INPUT_LIMIT, "output_token_limit": OUTPUT_LIMIT,
                "estimated_cost_usd_at_limits": round(estimate, 8), "request_count": 1,
            } for case, estimate in zip(cases_to_run, estimates)],
            "estimated_total_usd_at_text_limits": round(sum(estimates), 8),
            "committed_ledger_usd": round(budget.spent_usd, 8),
            "configured_budget_usd": args.budget_usd,
            "cost_warning": "Estimate is not a guaranteed billing cap; unknown failed-call usage remains reserved.",
        }, ensure_ascii=False, indent=2))
        return 0

    if not os.getenv("MERI_EVAL_OPENAI_API_KEY"):
        print("Live execution blocked: MERI_EVAL_OPENAI_API_KEY is not configured; no request was made.", file=sys.stderr)
        return 2
    try:
        provider = OpenAITextProvider()
    except Exception as exc:
        print(f"Live execution blocked: provider configuration failed ({type(exc).__name__}); no request was made.", file=sys.stderr)
        return 2

    records_path = RESULTS / "evaluation-records.jsonl"
    try:
        for case, estimate in zip(cases_to_run, estimates):
            request_id = str(uuid4())
            result = execute_text_once(
                provider, prompt=_prompt(case), max_input_tokens=INPUT_LIMIT,
                max_output_tokens=OUTPUT_LIMIT, estimated_cost_usd=estimate,
                budget=budget, request_id=request_id,
            )
            response = result.response
            parsed = None
            schema_valid = False
            outcome = "failed"
            error = result.error_details
            actual = None
            if response is not None:
                actual = actual_text_cost(response.usage)
                try:
                    parsed = validate_case_storyboard(
                        json.loads(response.raw_response), original_story=case.original_story,
                        input_language=case.input_language,
                        dialogue_language=case.dialogue_language,
                        page_count=case.page_count, panels_per_page=case.panels_per_page,
                    )
                    schema_valid = True
                    outcome = "completed"
                except Exception as exc:
                    error = f"response failed case validation ({type(exc).__name__})"
                budget.reconcile(request_id, actual)
            # On exception or unknown usage, keep its pre-call reservation in the ledger.
            append_record(records_path, EvaluationRecord(
                test_id=case.test_id, provider="openai", model="gpt-6-luna",
                input_language=case.input_language.value,
                dialogue_language=case.dialogue_language.value,
                request_timestamp=result.request_timestamp,
                latency_ms=result.latency_ms, request_id=result.request_id,
                budget_request_id=request_id,
                input_tokens=response.usage.input_tokens if response else None,
                output_tokens=response.usage.output_tokens if response else None,
                total_tokens=response.usage.total_tokens if response else None,
                cached_input_tokens=response.usage.cached_input_tokens if response else None,
                reasoning_tokens=response.usage.reasoning_tokens if response else None,
                usage_known=response.usage.known if response else False,
                estimated_cost_usd=estimate, usage_derived_cost_usd=actual,
                raw_response=response.raw_response if response else None,
                parsed_response=parsed.model_dump(mode="json") if parsed else None,
                schema_valid=schema_valid, error_details=error, outcome=outcome,
            ))
            if outcome != "completed":
                print(f"Text evaluation stopped at {case.test_id}; failed attempt recorded, no retry made.", file=sys.stderr)
                return 1
        print(json.dumps({
            "mode": "live", "provider_requests_made": len(cases_to_run),
            "completed_cases": len(cases_to_run),
            "committed_budget_usd": round(budget.spent_usd, 8),
            "budget_ceiling_usd": args.budget_usd,
            "records": str(records_path), "ledger": str(budget.ledger_path),
        }, indent=2))
        return 0
    except Exception as exc:
        print(f"Text evaluation stopped safely ({type(exc).__name__}); check the local ledger.", file=sys.stderr)
        return 1
    finally:
        provider.close()


if __name__ == "__main__":
    raise SystemExit(main())
