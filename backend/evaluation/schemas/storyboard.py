"""Evaluation-only strict schema; intentionally separate from app schemas."""
from enum import Enum
import json
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class InputLanguage(str, Enum):
    english = "english"
    roman_urdu = "roman_urdu"
    urdu_script = "urdu_script"


class DialogueLanguage(str, Enum):
    english = "english"
    roman_urdu = "roman_urdu"
    urdu_script = "urdu_script"


class CharacterRole(str, Enum):
    protagonist = "protagonist"
    antagonist = "antagonist"
    supporting = "supporting"


class PanelTextElementType(str, Enum):
    speech_bubble = "speech_bubble"
    narration = "narration"
    caption = "caption"


ShotType = Literal["extreme_wide", "wide", "medium", "close_up", "extreme_close_up"]
CameraAngle = Literal["eye_level", "low_angle", "high_angle", "overhead", "dutch_angle"]
Lighting = Literal["natural", "dramatic", "soft", "backlit", "low_key", "high_key"]
Mood = Literal["tense", "mysterious", "peaceful", "dramatic", "joyful", "dark", "hopeful"]
ColorPalette = Literal["warm", "cool", "monochrome", "muted", "vibrant", "dark"]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class StyleConfig(StrictModel):
    """Closed, strict-schema-compatible visual direction for a panel text element."""

    shot_type: ShotType | None
    camera_angle: CameraAngle | None
    lighting: Lighting | None
    mood: Mood | None
    color_palette: ColorPalette | None


class Character(StrictModel):
    name: str = Field(min_length=1)
    role: CharacterRole
    appearance: str | None
    hair: str | None
    eyes: str | None
    clothing: str | None
    distinctive_features: str | None
    personality: str | None
    abilities: str | None

    @model_validator(mode="after")
    def name_is_trimmed(self):
        if self.name != self.name.strip():
            raise ValueError("character name must not have surrounding whitespace")
        return self


class PanelTextElement(StrictModel):
    element_type: PanelTextElementType
    character_name: str | None
    content: str = Field(min_length=1)
    reading_order: int = Field(ge=1)
    style_config: StyleConfig


class Panel(StrictModel):
    panel_number: int = Field(ge=1, le=6)
    scene_description: str = Field(min_length=1)
    character_names: list[str]
    camera_and_composition: str = Field(min_length=1)
    text_elements: list[PanelTextElement]

    @model_validator(mode="after")
    def unique_character_names(self):
        if len(self.character_names) != len(set(self.character_names)):
            raise ValueError("character_names must not contain duplicates")
        if any(not name or name != name.strip() for name in self.character_names):
            raise ValueError("character_names must be non-empty trimmed names")
        return self


class Page(StrictModel):
    page_number: int = Field(ge=1, le=5)
    panels: list[Panel] = Field(min_length=2, max_length=6)

    @model_validator(mode="after")
    def contiguous_panel_numbers(self):
        expected = list(range(1, len(self.panels) + 1))
        actual = [panel.panel_number for panel in self.panels]
        if actual != expected:
            raise ValueError("panel numbers must be contiguous and start at 1")
        return self


class EvaluationStoryboard(StrictModel):
    title: str = Field(min_length=1)
    original_story: str = Field(min_length=1)
    refined_story: str = Field(min_length=1)
    input_language: InputLanguage
    dialogue_language: DialogueLanguage
    characters: list[Character] = Field(min_length=1)
    pages: list[Page] = Field(min_length=1, max_length=5)

    @model_validator(mode="after")
    def relationships_and_order(self):
        page_numbers = [page.page_number for page in self.pages]
        if page_numbers != list(range(1, len(self.pages) + 1)):
            raise ValueError("page numbers must be contiguous and start at 1")
        names = [character.name for character in self.characters]
        if len(names) != len(set(names)):
            raise ValueError("character names must be unique")
        known = set(names)
        for page in self.pages:
            for panel in page.panels:
                unknown = set(panel.character_names) - known
                if unknown:
                    raise ValueError(f"unknown participating character names: {sorted(unknown)}")
                for element in panel.text_elements:
                    if element.character_name is not None and element.character_name not in known:
                        raise ValueError("text element references an unknown character")
        return self


def validate_case_storyboard(
    payload: dict[str, object], *, original_story: str,
    input_language: InputLanguage, dialogue_language: DialogueLanguage,
    page_count: int = 3, panels_per_page: int = 3,
) -> EvaluationStoryboard:
    """Validate schema plus exact request-specific values without repairing data."""
    if not 1 <= page_count <= 5:
        raise ValueError("page_count must be between 1 and 5")
    if not 2 <= panels_per_page <= 6:
        raise ValueError("panels_per_page must be between 2 and 6")
    # Responses arrive as JSON text; JSON-mode validation accepts enum wire values
    # while retaining strict JSON type checks (unlike coercive Python-mode parsing).
    result = EvaluationStoryboard.model_validate_json(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    )
    if result.original_story != original_story:
        raise ValueError("original_story does not exactly match the provided input")
    if result.input_language != input_language:
        raise ValueError("input_language does not match the test case")
    if result.dialogue_language != dialogue_language:
        raise ValueError("dialogue_language does not match the test case")
    if len(result.pages) != page_count:
        raise ValueError(f"expected exactly {page_count} pages")
    if any(len(page.panels) != panels_per_page for page in result.pages):
        raise ValueError(f"expected exactly {panels_per_page} panels per page")
    return result
