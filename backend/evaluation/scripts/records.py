"""Local evaluation-record shape and conservative sensitive-value redaction."""
from datetime import datetime, timezone
from pathlib import Path
import json
import re
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


SECRET_PATTERNS = (
    re.compile(r"(?i)(sk-[A-Za-z0-9_-]{8,})"),
    re.compile(r"(?i)(bearer\s+)[A-Za-z0-9._~+/=-]+"),
    re.compile(r"(?i)(api[_-]?key\s*[:=]\s*)[^\s,;]+"),
)


def redact_sensitive(value: str) -> str:
    value = SECRET_PATTERNS[0].sub("[REDACTED_API_KEY]", value)
    value = SECRET_PATTERNS[1].sub(r"\1[REDACTED_TOKEN]", value)
    return SECRET_PATTERNS[2].sub(r"\1[REDACTED]", value)


class EvaluationRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    test_id: str
    provider: str | None = None
    model: str | None = None
    input_language: str
    dialogue_language: str
    request_timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    latency_ms: int | None = None
    request_id: str | None = None
    budget_request_id: str | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    total_tokens: int | None = None
    cached_input_tokens: int | None = None
    reasoning_tokens: int | None = None
    text_input_tokens: int | None = None
    input_image_tokens: int | None = None
    output_image_tokens: int | None = None
    usage_known: bool = False
    estimated_cost_usd: float | None = None
    # Calculated from returned usage and published rates; not invoice-confirmed.
    usage_derived_cost_usd: float | None = None
    actual_billed_cost_usd: float | None = None
    raw_response: str | None = None
    parsed_response: dict[str, Any] | None = None
    schema_valid: bool | None = None
    evaluation_scores: dict[str, float] | None = None
    error_details: str | None = None
    outcome: str = "planned"

    def sanitized(self) -> "EvaluationRecord":
        data = self.model_dump()
        for field in ("raw_response", "error_details"):
            if data[field] is not None:
                data[field] = redact_sensitive(data[field])
        return EvaluationRecord.model_validate(data)


def append_record(path: Path, record: EvaluationRecord) -> None:
    """Append one sanitized JSONL record beneath an explicitly supplied path."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as output:
        output.write(json.dumps(record.sanitized().model_dump(mode="json"), ensure_ascii=False) + "\n")
