import base64
import json

import httpx
import pytest
from pydantic import ValidationError

from evaluation.schemas.storyboard import EvaluationStoryboard
from evaluation.scripts.budget import Budget, actual_image_cost, actual_text_cost
from evaluation.scripts.openai_adapters import (
    OpenAIImageProvider, OpenAITextProvider, ProviderCallError,
)
from evaluation.scripts.providers import Usage


def storyboard_payload():
    return {
        "title": "The Riddle Book", "original_story": "original",
        "refined_story": "refined", "input_language": "english",
        "dialogue_language": "english", "characters": [{
            "name": "Explorer", "role": "protagonist", "appearance": None,
            "hair": None, "eyes": None, "clothing": None,
            "distinctive_features": None, "personality": None, "abilities": None,
        }],
        "pages": [{"page_number": 1, "panels": [{
            "panel_number": 1, "scene_description": "Finds a book",
            "character_names": ["Explorer"], "camera_and_composition": "Wide shot",
            "text_elements": [{"element_type": "narration", "character_name": None,
                "content": "The castle is quiet.", "reading_order": 1,
                "style_config": {"shot_type": None, "camera_angle": None,
                    "lighting": None, "mood": None, "color_palette": None}}],
        }, {"panel_number": 2, "scene_description": "Opens book",
            "character_names": ["Explorer"], "camera_and_composition": "Medium shot",
            "text_elements": []}] }],
    }


def test_provider_schema_every_object_is_closed_and_required():
    schema = EvaluationStoryboard.model_json_schema()

    def visit(node):
        if isinstance(node, dict):
            if node.get("type") == "object":
                assert node.get("additionalProperties") is False
                assert set(node.get("required", [])) == set(node.get("properties", {}))
            for value in node.values():
                visit(value)
        elif isinstance(node, list):
            for value in node:
                visit(value)

    visit(schema)


def test_text_adapter_posts_strict_responses_request_and_normalizes_usage():
    output = json.dumps(storyboard_payload())
    seen = {}

    def handler(request):
        seen["url"] = str(request.url)
        seen["body"] = json.loads(request.content)
        assert request.headers["authorization"] == "Bearer fake-test-key"
        return httpx.Response(200, headers={"x-request-id": "req-text-1"}, json={
            "status": "completed", "output_text": output,
            "usage": {"input_tokens": 200, "output_tokens": 300, "total_tokens": 500,
                "input_tokens_details": {"cached_tokens": 10},
                "output_tokens_details": {"reasoning_tokens": 20}},
        })

    client = httpx.Client(transport=httpx.MockTransport(handler))
    provider = OpenAITextProvider("fake-test-key", client=client)
    response = provider.generate_text(prompt="fixed prompt", max_input_tokens=2500, max_output_tokens=4000)
    assert seen["url"].endswith("/v1/responses")
    assert seen["body"]["model"] == "gpt-6-luna"
    assert seen["body"]["store"] is False
    assert seen["body"]["max_output_tokens"] == 4000
    assert seen["body"]["text"]["format"]["strict"] is True
    assert response.request_id == "req-text-1"
    assert response.usage.input_tokens == 200
    assert response.usage.cached_input_tokens == 10
    assert response.usage.reasoning_tokens == 20
    assert response.usage.known is True
    assert json.loads(response.raw_response)["original_story"] == "original"
    client.close()


@pytest.mark.parametrize("response_json, expected", [
    ({"status": "incomplete", "incomplete_details": {"reason": "max_output_tokens"}}, "not complete"),
    ({"status": "completed", "output_text": "not-json"}, "schema validation"),
    ({"status": "completed", "output": [{"content": [{"type": "refusal"}]}]}, "refused"),
])
def test_text_adapter_rejects_noncomplete_refused_or_malformed_output(response_json, expected):
    client = httpx.Client(transport=httpx.MockTransport(
        lambda request: httpx.Response(200, json=response_json)))
    provider = OpenAITextProvider("fake", client=client)
    with pytest.raises(ProviderCallError, match=expected):
        provider.generate_text(prompt="x", max_input_tokens=2500, max_output_tokens=4000)
    client.close()


def test_api_error_is_safe_and_no_retry():
    calls = 0

    def handler(request):
        nonlocal calls
        calls += 1
        return httpx.Response(429, headers={"x-request-id": "req-fail"},
                              json={"error": {"code": "rate_limit", "message": "sk-secret-token"}})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    provider = OpenAITextProvider("fake", client=client)
    with pytest.raises(ProviderCallError) as caught:
        provider.generate_text(prompt="x", max_input_tokens=2500, max_output_tokens=4000)
    assert calls == 1
    assert caught.value.request_id == "req-fail"
    assert "sk-secret-token" not in str(caught.value)
    client.close()


def test_image_adapter_generates_and_edits_png_with_same_reference_input():
    png = b"\x89PNG\r\n\x1a\nfixture"
    encoded = base64.b64encode(png).decode()
    requests = []

    def handler(request):
        requests.append(request)
        if request.url.path.endswith("/generations"):
            assert request.headers.get("content-type", "").startswith("application/json")
            body = json.loads(request.content)
            assert body["model"] == "gpt-image-2.6-sunburst"
            assert body["size"] == "1024x1024" and body["quality"] == "low"
        else:
            assert request.url.path.endswith("/edits")
            assert request.headers.get("content-type", "").startswith("multipart/form-data")
            assert png in request.content
        return httpx.Response(200, headers={"x-request-id": f"req-image-{len(requests)}"}, json={
            "created": 1, "data": [{"b64_json": encoded}],
            "usage": {"input_tokens": 1010, "output_tokens": 823, "total_tokens": 1833,
                "input_tokens_details": {"text_tokens": 10, "image_tokens": 1000},
                "output_tokens_details": {"image_tokens": 823}},
        })

    client = httpx.Client(transport=httpx.MockTransport(handler))
    provider = OpenAIImageProvider("fake", client=client)
    settings = {"size": "1024x1024", "quality": "low", "output_format": "png"}
    reference = provider.generate_image(prompt="canonical explorer, no text", reference_image=None, settings=settings)
    panel = provider.generate_image(prompt="panel, no text", reference_image=reference.image_bytes, settings=settings)
    assert len(requests) == 2
    assert reference.image_bytes == png and panel.image_bytes == png
    assert reference.request_id == "req-image-1"
    assert panel.usage.text_input_tokens == 10
    assert panel.usage.input_image_tokens == 1000
    assert panel.usage.output_image_tokens == 823
    assert actual_image_cost(reference.usage, has_reference=False) == pytest.approx(0.02474)
    assert actual_image_cost(panel.usage, has_reference=True) == pytest.approx(0.03274)
    client.close()


def test_image_adapter_rejects_invalid_reference_without_network():
    client = httpx.Client(transport=httpx.MockTransport(
        lambda request: pytest.fail("network call must not happen")))
    provider = OpenAIImageProvider("fake", client=client)
    with pytest.raises(ProviderCallError, match="non-empty PNG"):
        provider.generate_image(prompt="panel", reference_image=b"bad", settings={})
    client.close()


def test_missing_key_fails_safely(monkeypatch):
    monkeypatch.delenv("MERI_EVAL_OPENAI_API_KEY", raising=False)
    with pytest.raises(ProviderCallError, match="not configured"):
        OpenAITextProvider()


def test_usage_cost_and_persistent_unknown_reservation(tmp_path):
    assert actual_text_cost(Usage(input_tokens=100, output_tokens=200, known=True)) == pytest.approx(0.00011)
    path = tmp_path / "ledger.jsonl"
    budget = Budget(ceiling_usd=30, ledger_path=path)
    budget.reserve_before_call(0.5, "request-1")
    budget.reconcile("request-1", None)
    loaded = Budget(ceiling_usd=30, ledger_path=path)
    assert loaded.spent_usd == pytest.approx(0.5)
    loaded.reserve_before_call(0.1, "request-2")
    loaded.reconcile("request-2", 0.07)
    assert loaded.spent_usd == pytest.approx(0.57)
