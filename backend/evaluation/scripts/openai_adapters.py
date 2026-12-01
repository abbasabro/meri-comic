"""Small evaluation-only OpenAI adapters using the existing provider protocols."""
import base64
import json
import os
from typing import Any

import httpx

from ..schemas.storyboard import EvaluationStoryboard
from .providers import ProviderResponse, Usage

TEXT_MODEL = "gpt-6-luna"
IMAGE_MODEL = "gpt-image-2.6-sunburst"
API_BASE = "https://api.openai.com/v1"
TIMEOUT = httpx.Timeout(90.0, connect=10.0)


class ProviderCallError(RuntimeError):
    """Redacted, retry-free provider error suitable for an evaluation record."""

    def __init__(self, message: str, *, status_code: int | None = None,
                 error_code: str | None = None, request_id: str | None = None):
        super().__init__(message)
        self.status_code = status_code
        self.error_code = error_code
        self.request_id = request_id


def _headers(api_key: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {api_key}", "Accept": "application/json"}


def _error(response: httpx.Response) -> ProviderCallError:
    request_id = response.headers.get("x-request-id")
    try:
        body = response.json()
        error = body.get("error") if isinstance(body, dict) else None
        code = error.get("code") if isinstance(error, dict) else None
    except (ValueError, AttributeError):
        code = None
    # Never include provider error message/body: it is not needed to diagnose
    # the class of failure and must not leak prompt content or credentials.
    safe_code = str(code)[:100] if code and all(c.isalnum() or c in "_.-" for c in str(code)) else None
    detail = f"provider request failed (HTTP {response.status_code}"
    if safe_code:
        detail += f", code={safe_code}"
    detail += ")"
    return ProviderCallError(detail, status_code=response.status_code,
                             error_code=safe_code, request_id=request_id)


def _usage(payload: dict[str, Any], *, image: bool = False) -> Usage:
    raw = payload.get("usage")
    if not isinstance(raw, dict):
        return Usage(known=False)
    if image:
        details_in = raw.get("input_tokens_details") or {}
        details_out = raw.get("output_tokens_details") or {}
        return Usage(
            input_tokens=_optional_int(raw.get("input_tokens")),
            output_tokens=_optional_int(raw.get("output_tokens")),
            total_tokens=_optional_int(raw.get("total_tokens")),
            text_input_tokens=_optional_int(details_in.get("text_tokens")),
            input_image_tokens=_optional_int(details_in.get("image_tokens")),
            output_image_tokens=_optional_int(details_out.get("image_tokens"))
            if details_out.get("image_tokens") is not None else _optional_int(raw.get("output_tokens")),
            known=all(key in raw for key in ("input_tokens", "output_tokens", "total_tokens")),
        )
    details_in = raw.get("input_tokens_details") or {}
    details_out = raw.get("output_tokens_details") or {}
    return Usage(
        input_tokens=_optional_int(raw.get("input_tokens")),
        output_tokens=_optional_int(raw.get("output_tokens")),
        total_tokens=_optional_int(raw.get("total_tokens")),
        cached_input_tokens=_optional_int(details_in.get("cached_tokens")),
        reasoning_tokens=_optional_int(details_out.get("reasoning_tokens")),
        known=all(key in raw for key in ("input_tokens", "output_tokens", "total_tokens")),
    )


def _optional_int(value: Any) -> int | None:
    return value if isinstance(value, int) and not isinstance(value, bool) else None


def _client(client: httpx.Client | None) -> tuple[httpx.Client, bool]:
    return (client, False) if client is not None else (httpx.Client(timeout=TIMEOUT), True)


class OpenAITextProvider:
    provider_name = "openai"
    model = TEXT_MODEL

    def __init__(self, api_key: str | None = None, *, client: httpx.Client | None = None):
        self.api_key = api_key or os.getenv("MERI_EVAL_OPENAI_API_KEY")
        if not self.api_key:
            raise ProviderCallError("MERI_EVAL_OPENAI_API_KEY is not configured")
        self.client, self.owns_client = _client(client)

    def generate_text(self, *, prompt: str, max_input_tokens: int,
                      max_output_tokens: int) -> ProviderResponse:
        if max_output_tokens < 16 or max_output_tokens > 4000:
            raise ProviderCallError("evaluation output-token limit must be between 16 and 4000")
        schema = EvaluationStoryboard.model_json_schema()
        body = {
            "model": self.model,
            "instructions": "Return exactly one evaluation storyboard JSON object. Preserve original_story exactly.",
            "input": prompt,
            "max_output_tokens": max_output_tokens,
            "store": False,
            "text": {"format": {
                "type": "json_schema", "name": "meri_comic_evaluation_storyboard",
                "strict": True, "schema": schema,
            }},
        }
        # Approximate byte-size check without calling the separate token-count
        # endpoint, whose billing has not been confirmed. The response's exact
        # input usage is recorded and reconciled after the request.
        request_bytes = len(json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        if request_bytes > max_input_tokens * 4:
            raise ProviderCallError("request exceeds the local input-size check")
        try:
            response = self.client.post(
                f"{API_BASE}/responses", headers=_headers(self.api_key), json=body
            )
        except httpx.TimeoutException as exc:
            raise ProviderCallError("provider request timed out; billing outcome is unknown") from exc
        except httpx.HTTPError as exc:
            raise ProviderCallError(f"provider transport failed ({type(exc).__name__}); billing outcome is unknown") from exc
        if not response.is_success:
            raise _error(response)
        request_id = response.headers.get("x-request-id")
        try:
            payload = response.json()
        except ValueError as exc:
            raise ProviderCallError("provider returned malformed response JSON", request_id=request_id) from exc
        if payload.get("status") != "completed":
            reason = payload.get("incomplete_details", {}).get("reason") or payload.get("status") or "unknown"
            raise ProviderCallError(f"provider response was not complete ({str(reason)[:80]})", request_id=request_id)
        if any(
            isinstance(part, dict) and part.get("type") == "refusal"
            for item in payload.get("output", []) if isinstance(item, dict)
            for part in item.get("content", [])
        ):
            raise ProviderCallError("provider refused the storyboard request", request_id=request_id)
        output_text = payload.get("output_text")
        if not isinstance(output_text, str):
            output_text = _extract_output_text(payload)
        try:
            parsed = EvaluationStoryboard.model_validate_json(output_text)
        except Exception as exc:
            raise ProviderCallError(f"provider output failed storyboard schema validation ({type(exc).__name__})",
                                    request_id=request_id) from exc
        # Serialization is canonical only after the complete parsed response has
        # passed the local contract; no field is repaired or dropped.
        return ProviderResponse(self.provider_name, self.model, output_text,
                                _usage(payload), request_id=request_id)

    def close(self) -> None:
        if self.owns_client:
            self.client.close()


def _extract_output_text(payload: dict[str, Any]) -> str:
    texts: list[str] = []
    for item in payload.get("output", []):
        if not isinstance(item, dict):
            continue
        for part in item.get("content", []):
            if not isinstance(part, dict):
                continue
            if part.get("type") == "refusal":
                raise ProviderCallError("provider refused the storyboard request")
            if part.get("type") == "output_text" and isinstance(part.get("text"), str):
                texts.append(part["text"])
    return "".join(texts)


class OpenAIImageProvider:
    provider_name = "openai"
    model = IMAGE_MODEL

    def __init__(self, api_key: str | None = None, *, client: httpx.Client | None = None):
        self.api_key = api_key or os.getenv("MERI_EVAL_OPENAI_API_KEY")
        if not self.api_key:
            raise ProviderCallError("MERI_EVAL_OPENAI_API_KEY is not configured")
        self.client, self.owns_client = _client(client)

    def generate_image(self, *, prompt: str, reference_image: bytes | None,
                       settings: dict[str, object]) -> ProviderResponse:
        if settings.get("size", "1024x1024") != "1024x1024" or settings.get("quality", "low") != "low":
            raise ProviderCallError("evaluation image settings must be 1024x1024 and low quality")
        if reference_image is not None and (not reference_image.startswith(b"\x89PNG\r\n\x1a\n") or len(reference_image) == 0):
            raise ProviderCallError("reference image must be a non-empty PNG")
        fields = {
            "model": self.model, "prompt": prompt, "size": "1024x1024",
            "quality": "low", "output_format": "png", "n": "1",
        }
        try:
            if reference_image is None:
                response = self.client.post(
                    f"{API_BASE}/images/generations", headers=_headers(self.api_key), json={
                        **fields, "n": 1,
                    },
                )
            else:
                response = self.client.post(
                    f"{API_BASE}/images/edits", headers=_headers(self.api_key),
                    data=fields,
                    files={"image[]": ("canonical-reference.png", reference_image, "image/png")},
                )
        except httpx.TimeoutException as exc:
            raise ProviderCallError("provider request timed out; billing outcome is unknown") from exc
        except httpx.HTTPError as exc:
            raise ProviderCallError(f"provider transport failed ({type(exc).__name__}); billing outcome is unknown") from exc
        if not response.is_success:
            raise _error(response)
        request_id = response.headers.get("x-request-id")
        try:
            payload = response.json()
            data = payload["data"][0]
            image_bytes = base64.b64decode(data["b64_json"], validate=True)
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise ProviderCallError("provider returned malformed image response", request_id=request_id) from exc
        if not image_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ProviderCallError("provider output is not a valid PNG", request_id=request_id)
        return ProviderResponse(
            self.provider_name, self.model,
            raw_response=json.dumps({"created": payload.get("created"), "format": "png"}),
            usage=_usage(payload, image=True), request_id=request_id, image_bytes=image_bytes,
        )

    def close(self) -> None:
        if self.owns_client:
            self.client.close()
