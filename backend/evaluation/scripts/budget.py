"""Preflight budget estimates and hard local spend gate for future live calls."""
from dataclasses import dataclass
import json
from pathlib import Path
from uuid import uuid4


@dataclass(frozen=True)
class PriceBook:
    text_input_per_million: float = 0.10
    text_output_per_million: float = 0.50
    image_text_input_per_million: float = 5.0
    image_input_per_million: float = 8.0
    image_output_per_million: float = 30.0
    image_output_per_image: float = 0.02469


@dataclass
class Budget:
    ceiling_usd: float = 30.0
    spent_usd: float = 0.0
    ledger_path: Path | None = None
    _requests: dict[str, dict[str, float | None]] | None = None

    def __post_init__(self) -> None:
        self._requests = {}
        if self.ledger_path and self.ledger_path.exists():
            for line in self.ledger_path.read_text(encoding="utf-8").splitlines():
                if not line.strip():
                    continue
                event = json.loads(line)
                request_id = event["request_id"]
                state = self._requests.setdefault(request_id, {"estimate": None, "actual": None})
                if event["event"] == "reserved":
                    state["estimate"] = float(event["estimated_cost_usd"])
                elif event["event"] == "reconciled":
                    state["actual"] = None if event.get("actual_cost_usd") is None else float(event["actual_cost_usd"])
            self.spent_usd = sum(
                float(state["actual"] if state["actual"] is not None else state["estimate"] or 0)
                for state in self._requests.values()
            )

    def authorize_estimate(self, estimate_usd: float) -> None:
        if estimate_usd < 0:
            raise ValueError("estimate must not be negative")
        if self.spent_usd + estimate_usd > self.ceiling_usd:
            raise BudgetExceeded(
                f"estimated request cost would exceed configured evaluation budget "
                f"(${self.ceiling_usd:.2f}); no request was made"
            )

    def reserve_before_call(self, estimate_usd: float, request_id: str | None = None) -> str:
        """Reserve a conservative estimate before invocation; failed calls stay reserved."""
        self.authorize_estimate(estimate_usd)
        request_id = request_id or str(uuid4())
        if self._requests is not None and request_id in self._requests:
            raise ValueError("request_id is already present in the cost ledger")
        if self._requests is not None:
            self._requests[request_id] = {"estimate": estimate_usd, "actual": None}
        self.spent_usd += estimate_usd
        self._append_event({"event": "reserved", "request_id": request_id, "estimated_cost_usd": estimate_usd})
        return request_id

    def reconcile(self, request_id: str, actual_cost_usd: float | None) -> None:
        """Replace a request's estimate commitment with actual cost, or retain estimate if unknown."""
        if actual_cost_usd is not None and actual_cost_usd < 0:
            raise ValueError("actual cost must not be negative")
        if self._requests is None or request_id not in self._requests:
            raise ValueError("cannot reconcile a request without a prior reservation")
        state = self._requests[request_id]
        previous = float(state["actual"] if state["actual"] is not None else state["estimate"] or 0)
        state["actual"] = actual_cost_usd
        current = float(actual_cost_usd if actual_cost_usd is not None else state["estimate"] or 0)
        self.spent_usd += current - previous
        self._append_event({"event": "reconciled", "request_id": request_id, "actual_cost_usd": actual_cost_usd})

    def _append_event(self, event: dict[str, object]) -> None:
        if self.ledger_path is None:
            return
        self.ledger_path.parent.mkdir(parents=True, exist_ok=True)
        with self.ledger_path.open("a", encoding="utf-8") as ledger:
            ledger.write(json.dumps(event, separators=(",", ":")) + "\n")


class BudgetExceeded(RuntimeError):
    pass


def estimate_text_cost(input_tokens: int, output_tokens: int, prices: PriceBook = PriceBook()) -> float:
    return (input_tokens * prices.text_input_per_million + output_tokens * prices.text_output_per_million) / 1_000_000


def estimate_image_cost(
    *, text_tokens: int, image_input_tokens: int, output_images: int = 1,
    prices: PriceBook = PriceBook(),
) -> float:
    return (
        text_tokens * prices.image_text_input_per_million
        + image_input_tokens * prices.image_input_per_million
    ) / 1_000_000 + output_images * prices.image_output_per_image


def actual_text_cost(usage, prices: PriceBook = PriceBook()) -> float | None:
    if not usage.known or usage.input_tokens is None or usage.output_tokens is None:
        return None
    cached = min(usage.cached_input_tokens or 0, usage.input_tokens)
    return ((usage.input_tokens - cached) * prices.text_input_per_million
            + cached * (prices.text_input_per_million * 0.1)
            + usage.output_tokens * prices.text_output_per_million) / 1_000_000


def actual_image_cost(usage, *, has_reference: bool, prices: PriceBook = PriceBook()) -> float | None:
    if not usage.known or usage.output_image_tokens is None:
        return None
    text_tokens = usage.text_input_tokens
    image_tokens = usage.input_image_tokens
    if text_tokens is None or (has_reference and image_tokens is None):
        return None
    text_cost = text_tokens * prices.image_text_input_per_million
    reference_cost = (image_tokens or 0) * prices.image_input_per_million if has_reference else 0
    output_cost = usage.output_image_tokens * prices.image_output_per_million
    return (text_cost + reference_cost + output_cost) / 1_000_000
