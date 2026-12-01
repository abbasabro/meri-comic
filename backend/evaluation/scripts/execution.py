"""Single-call execution helpers with a mandatory pre-call budget reservation."""
from dataclasses import dataclass
from datetime import datetime, timezone
from time import monotonic
from typing import Any

from .budget import Budget
from .providers import ImageProvider, ProviderResponse, TextProvider


@dataclass(frozen=True)
class CallResult:
    response: ProviderResponse | None
    latency_ms: int
    error_details: str | None = None
    request_id: str | None = None
    request_timestamp: datetime | None = None


def execute_text_once(
    provider: TextProvider, *, prompt: str, max_input_tokens: int, max_output_tokens: int,
    estimated_cost_usd: float, budget: Budget,
    request_id: str | None = None,
) -> CallResult:
    """Make exactly one provider call after reserving its estimate; never retries."""
    request_id = budget.reserve_before_call(estimated_cost_usd, request_id)
    timestamp = datetime.now(timezone.utc)
    started = monotonic()
    try:
        response = provider.generate_text(
            prompt=prompt, max_input_tokens=max_input_tokens,
            max_output_tokens=max_output_tokens,
        )
        return CallResult(response=response, latency_ms=round((monotonic() - started) * 1000),
                          request_id=response.request_id or request_id, request_timestamp=timestamp)
    except Exception as exc:  # provider exceptions must not leak request headers/secrets
        from .records import redact_sensitive
        return CallResult(
            response=None,
            latency_ms=round((monotonic() - started) * 1000),
            error_details=redact_sensitive(f"{type(exc).__name__}: {exc}"),
            request_id=getattr(exc, "request_id", None) or request_id,
            request_timestamp=timestamp,
        )


def execute_image_once(
    provider: ImageProvider, *, prompt: str, reference_image: bytes | None,
    settings: dict[str, Any], estimated_cost_usd: float, budget: Budget,
    request_id: str | None = None,
) -> CallResult:
    """Make exactly one provider call after reserving its estimate; never retries."""
    request_id = budget.reserve_before_call(estimated_cost_usd, request_id)
    timestamp = datetime.now(timezone.utc)
    started = monotonic()
    try:
        response = provider.generate_image(
            prompt=prompt, reference_image=reference_image, settings=settings
        )
        return CallResult(response=response, latency_ms=round((monotonic() - started) * 1000),
                          request_id=response.request_id or request_id, request_timestamp=timestamp)
    except Exception as exc:
        from .records import redact_sensitive
        return CallResult(
            response=None,
            latency_ms=round((monotonic() - started) * 1000),
            error_details=redact_sensitive(f"{type(exc).__name__}: {exc}"),
            request_id=getattr(exc, "request_id", None) or request_id,
            request_timestamp=timestamp,
        )
