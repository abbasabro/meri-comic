import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from evaluation.schemas.storyboard import (
    DialogueLanguage, EvaluationStoryboard, InputLanguage, validate_case_storyboard,
)
from evaluation.scripts.budget import Budget, BudgetExceeded, estimate_text_cost
from evaluation.scripts.cases import ENGLISH_STORY, REQUIRED_TEXT_CASES, ROMAN_URDU_STORY
from evaluation.scripts.records import EvaluationRecord, append_record
from evaluation.scripts.execution import execute_text_once
from evaluation.scripts.providers import ProviderResponse, Usage
from evaluation.scripts import run_images, run_text


def valid_payload(story=ENGLISH_STORY):
    return {
        "title": "The Riddle Book",
        "original_story": story,
        "refined_story": "An explorer finds a book and solves its riddle to escape.",
        "input_language": "english",
        "dialogue_language": "english",
        "characters": [{
            "name": "Explorer", "role": "protagonist", "appearance": "Unspecified",
            "hair": None, "eyes": None, "clothing": "Unspecified",
            "distinctive_features": None, "personality": None, "abilities": None,
        }],
        "pages": [{
            "page_number": page,
            "panels": [{
                "panel_number": panel, "scene_description": f"Scene {page}-{panel}",
                "character_names": ["Explorer"], "camera_and_composition": "Wide shot",
                "text_elements": [{
                    "element_type": "speech_bubble", "character_name": "Explorer",
                    "content": "What is the answer?", "reading_order": 1,
                    "style_config": {
                        "shot_type": None, "camera_angle": None, "lighting": None,
                        "mood": None, "color_palette": None,
                    },
                }],
            } for panel in range(1, 4)],
        } for page in range(1, 4)],
    }


def validate_raw(payload):
    return EvaluationStoryboard.model_validate_json(json.dumps(payload))


def test_exact_six_required_cases_cross_language_pairs_and_stories():
    assert len(REQUIRED_TEXT_CASES) == 6
    assert {(case.input_language.value, case.dialogue_language.value) for case in REQUIRED_TEXT_CASES} == {
        (source, dialogue)
        for source in ("english", "roman_urdu")
        for dialogue in ("english", "roman_urdu", "urdu_script")
    }
    assert {case.original_story for case in REQUIRED_TEXT_CASES} == {ENGLISH_STORY, ROMAN_URDU_STORY}


def test_valid_storyboard_and_exact_original_story_preservation():
    payload = valid_payload()
    parsed = validate_case_storyboard(
        payload, original_story=ENGLISH_STORY,
        input_language=InputLanguage.english, dialogue_language=DialogueLanguage.english,
    )
    assert parsed.original_story == ENGLISH_STORY
    assert parsed.refined_story != parsed.original_story


def test_changed_original_story_is_rejected_without_repair():
    payload = valid_payload()
    payload["original_story"] = ENGLISH_STORY + " "
    with pytest.raises(ValueError, match="exactly match"):
        validate_case_storyboard(
            payload, original_story=ENGLISH_STORY,
            input_language=InputLanguage.english, dialogue_language=DialogueLanguage.english,
        )


@pytest.mark.parametrize("mutate", [
    lambda p: p["characters"][0].update(role="wizard"),
    lambda p: p["pages"][0]["panels"][0].update(element_type="speech"),
])
def test_unsupported_enums_are_rejected(mutate):
    payload = valid_payload()
    mutate(payload)
    with pytest.raises(ValidationError):
        validate_raw(payload)


@pytest.mark.parametrize("count", [1, 7])
def test_panel_counts_outside_schema_limits_are_rejected(count):
    payload = valid_payload()
    panel = payload["pages"][0]["panels"][0]
    payload["pages"][0]["panels"] = [dict(panel, panel_number=n) for n in range(1, count + 1)]
    with pytest.raises(ValidationError):
        validate_raw(payload)


def test_required_case_rejects_panel_count_other_than_exactly_three():
    payload = valid_payload()
    payload["pages"][0]["panels"].pop()
    with pytest.raises(ValueError, match="expected exactly 3 panels per page"):
        validate_case_storyboard(
            payload, original_story=ENGLISH_STORY,
            input_language=InputLanguage.english, dialogue_language=DialogueLanguage.english,
        )


@pytest.mark.parametrize("mutate", [
    lambda p: p.pop("title"),
    lambda p: p.update(unexpected="forbidden"),
    lambda p: p["pages"][0]["panels"][0].update(extra="forbidden"),
])
def test_missing_and_extra_fields_are_rejected(mutate):
    payload = valid_payload()
    mutate(payload)
    with pytest.raises(ValidationError):
        validate_raw(payload)


def test_style_config_is_closed_required_and_nullable():
    schema = EvaluationStoryboard.model_json_schema()
    style_schema = schema["$defs"]["StyleConfig"]
    expected = ["shot_type", "camera_angle", "lighting", "mood", "color_palette"]
    assert style_schema["required"] == expected
    assert style_schema["additionalProperties"] is False
    payload = valid_payload()
    assert validate_raw(payload)
    payload["pages"][0]["panels"][0]["text_elements"][0]["style_config"]["unexpected"] = "not allowed"
    with pytest.raises(ValidationError):
        validate_raw(payload)


@pytest.mark.parametrize("field,value", [
    ("shot_type", "panoramic"), ("camera_angle", "bird_eye"),
    ("lighting", "neon"), ("mood", "suspenseful"), ("color_palette", "sepia"),
])
def test_style_config_rejects_unsupported_values(field, value):
    payload = valid_payload()
    payload["pages"][0]["panels"][0]["text_elements"][0]["style_config"][field] = value
    with pytest.raises(ValidationError):
        validate_raw(payload)


def test_style_config_requires_every_key():
    payload = valid_payload()
    del payload["pages"][0]["panels"][0]["text_elements"][0]["style_config"]["mood"]
    with pytest.raises(ValidationError):
        validate_raw(payload)


def test_unknown_participating_character_is_rejected():
    payload = valid_payload()
    payload["pages"][0]["panels"][0]["character_names"] = ["Creature"]
    with pytest.raises(ValidationError, match="unknown participating"):
        validate_raw(payload)


def test_page_order_is_contiguous():
    payload = valid_payload()
    payload["pages"][1]["page_number"] = 4
    with pytest.raises(ValidationError, match="contiguous"):
        validate_raw(payload)


def test_budget_allows_within_limit_and_rejects_over_limit():
    Budget(ceiling_usd=3.0).authorize_estimate(2.99)
    with pytest.raises(BudgetExceeded, match="no request was made"):
        Budget(ceiling_usd=3.0, spent_usd=2.9).authorize_estimate(0.11)
    with pytest.raises(BudgetExceeded, match=r"\$3.00"):
        Budget(ceiling_usd=3.0).authorize_estimate(3.000001)
    assert estimate_text_cost(2500, 4000) == pytest.approx(0.00225)


def test_mock_provider_response_is_recorded_once_after_budget_reservation():
    class MockTextProvider:
        calls = 0

        def generate_text(self, *, prompt, max_input_tokens, max_output_tokens):
            self.calls += 1
            assert max_input_tokens == 2500
            assert max_output_tokens == 4000
            return ProviderResponse(
                provider="mock", model="mock-text", raw_response='{"ok":true}',
                usage=Usage(input_tokens=12, output_tokens=8),
            )

    provider = MockTextProvider()
    budget = Budget(ceiling_usd=1.0)
    result = execute_text_once(
        provider, prompt="fixed prompt", max_input_tokens=2500, max_output_tokens=4000,
        estimated_cost_usd=0.2, budget=budget,
    )
    assert result.response.raw_response == '{"ok":true}'
    assert result.response.usage.output_tokens == 8
    assert provider.calls == 1
    assert budget.spent_usd == pytest.approx(0.2)


def test_budget_rejection_happens_before_mock_provider_call():
    class MockTextProvider:
        called = False

        def generate_text(self, **kwargs):
            self.called = True
            raise AssertionError("provider must not be called")

    provider = MockTextProvider()
    with pytest.raises(BudgetExceeded):
        execute_text_once(
            provider, prompt="", max_input_tokens=2500, max_output_tokens=10, estimated_cost_usd=0.2,
            budget=Budget(ceiling_usd=0.1),
        )
    assert provider.called is False


def test_text_dry_run_lists_six_cases_and_no_provider_calls(capsys, monkeypatch):
    monkeypatch.setattr(run_text, "OpenAITextProvider", lambda: pytest.fail("provider must not be created"))
    assert run_text.main([]) == 0
    result = json.loads(capsys.readouterr().out)
    assert result["mode"] == "dry-run"
    assert result["provider_requests_made"] == 0
    assert len(result["cases"]) == 6
    assert all(case["input_token_limit"] == 2500 and case["output_token_limit"] == 4000 for case in result["cases"])


def test_image_dry_run_lists_five_outputs_and_no_uploads(capsys, monkeypatch):
    monkeypatch.setattr(run_images, "OpenAIImageProvider", lambda: pytest.fail("provider must not be created"))
    assert run_images.main([]) == 0
    result = json.loads(capsys.readouterr().out)
    assert result["provider_requests_made"] == 0
    assert result["supabase_uploads"] == 0
    assert len(result["outputs"]) == 5
    assert result["canonical_reference_provided"] is False
    reference = result["outputs"][0]
    assert reference["image_input_tokens_allowance"] == 0
    assert reference["image_reference_input_estimate_usd"] == 0
    assert reference["has_canonical_reference_input"] is False
    referenced = result["outputs"][1:]
    assert all(item["has_canonical_reference_input"] for item in referenced)
    assert all(item["image_input_tokens_allowance"] == 39063 for item in referenced)
    assert all(item["text_prompt_cost_usd"] == 0.005 for item in result["outputs"])
    assert result["planned_reference_input_cost_usd"] == pytest.approx(1.250016)
    assert result["full_reference_reserve_usd"] == 2.5
    assert result["full_reference_reserve_tokens"] == 312500
    assert result["configured_budget_usd"] == 30.0
    assert sum(item["image_input_tokens_allowance"] for item in result["outputs"]) == 4 * 39063
    assert sum(item["image_input_tokens_allowance"] + item["manual_retry_reference_tokens_allowance"]
               for item in result["outputs"]) == 312500
    assert result["estimated_total_usd"] == pytest.approx(1.398466)


def test_live_flag_without_key_fails_before_provider_construction(capsys, monkeypatch):
    monkeypatch.delenv("MERI_EVAL_OPENAI_API_KEY", raising=False)
    assert run_text.main(["--live"]) == 2
    assert "no request was made" in capsys.readouterr().err


def test_record_redacts_credentials_and_appends_jsonl(tmp_path: Path):
    record = EvaluationRecord(
        test_id="case", input_language="english", dialogue_language="english",
        raw_response="token sk-abcdefghi", error_details="Bearer eyJsecret",
    )
    destination = tmp_path / "record.jsonl"
    append_record(destination, record)
    saved = json.loads(destination.read_text(encoding="utf-8"))
    assert "sk-abcdefghi" not in saved["raw_response"]
    assert "eyJsecret" not in saved["error_details"]
    assert saved["schema_valid"] is None
