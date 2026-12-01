"""Provider-independent interfaces; intentionally no live vendor adapter."""
from dataclasses import dataclass, field
from typing import Protocol
from datetime import datetime, timezone


@dataclass(frozen=True)
class Usage:
    input_tokens: int | None = None
    output_tokens: int | None = None
    total_tokens: int | None = None
    cached_input_tokens: int | None = None
    reasoning_tokens: int | None = None
    text_input_tokens: int | None = None
    input_image_tokens: int | None = None
    output_image_tokens: int | None = None
    known: bool = False


@dataclass(frozen=True)
class ProviderResponse:
    provider: str
    model: str
    raw_response: str
    usage: Usage = Usage()
    request_id: str | None = None
    image_bytes: bytes | None = None
    request_timestamp: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


class TextProvider(Protocol):
    def generate_text(
        self, *, prompt: str, max_input_tokens: int, max_output_tokens: int
    ) -> ProviderResponse: ...


class ImageProvider(Protocol):
    def generate_image(
        self, *, prompt: str, reference_image: bytes | None, settings: dict[str, object]
    ) -> ProviderResponse: ...
