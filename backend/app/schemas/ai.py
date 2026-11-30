"""Production-only closed Structured Outputs contracts and semantic validation."""
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.comics import InputLanguage
from app.schemas.content import CharacterRole, TextElementType


class Closed(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RefineRequest(Closed):
    original_story: str = Field(min_length=20, max_length=20000)
    input_language: InputLanguage
    genre: str = Field(max_length=100)
    comic_id: UUID | None = None


class Refinement(Closed):
    refined_story: str = Field(min_length=1, max_length=30000)


class VisualCharacter(Closed):
    name: str = Field(min_length=1, max_length=200)
    role: CharacterRole
    appearance: str = Field(min_length=1, max_length=4000)
    hair: str
    eyes: str
    clothing: str
    distinctive_features: str
    personality: str
    abilities: str


class TextStyle(Closed):
    subtype: Literal["speech", "thought", "whisper", "shout"] | None


class TextPosition(Closed):
    x: float = Field(ge=0, le=100)
    y: float = Field(ge=0, le=100)
    position: Literal["top-left", "top-right", "bottom-left", "bottom-right"]
    tailDirection: Literal["bottom-left", "bottom-right", "top-left", "top-right"] | None


class PlannedText(Closed):
    element_type: TextElementType
    character_name: str | None
    content: str = Field(min_length=1, max_length=2000)
    reading_order: int = Field(ge=1)
    position_config: TextPosition
    style_config: TextStyle


class PlannedPanel(Closed):
    panel_number: int = Field(ge=1, le=6)
    scene_description: str = Field(min_length=1, max_length=6000)
    composition: str = Field(min_length=1, max_length=1500)
    character_names: list[str] = Field(max_length=6)
    text_elements: list[PlannedText] = Field(max_length=8)


class PlannedPage(Closed):
    page_number: int = Field(ge=1, le=5)
    panels: list[PlannedPanel] = Field(min_length=2, max_length=6)


class Storyboard(Closed):
    title: str = Field(min_length=1, max_length=200)
    characters: list[VisualCharacter] = Field(max_length=6)
    pages: list[PlannedPage] = Field(min_length=1, max_length=5)

    def validate_for(self, comic: dict, characters: list[dict]) -> "Storyboard":
        if len(comic["panels_per_page"]) != comic["page_count"]:
            raise ValueError("one independent panel count is required per page")
        names = [c.name for c in self.characters]
        if len(set(names)) != len(names):
            raise ValueError("character names must be unique")
        if characters:
            if set(names) != {c["name"] for c in characters}:
                raise ValueError("user character identities must be preserved")
            # User-owned profiles remain authoritative; generated descriptions never overwrite them.
        if [p.page_number for p in self.pages] != list(range(1, comic["page_count"] + 1)):
            raise ValueError("page count or ordering does not match comic")
        for page, count in zip(self.pages, comic["panels_per_page"]):
            if [p.panel_number for p in page.panels] != list(range(1, count + 1)):
                raise ValueError("panel counts or ordering do not match comic")
            for panel in page.panels:
                if len(set(panel.character_names)) != len(panel.character_names) or not set(panel.character_names) <= set(names):
                    raise ValueError("invalid panel character references")
                if [t.reading_order for t in panel.text_elements] != list(range(1, len(panel.text_elements) + 1)):
                    raise ValueError("text reading order must be contiguous")
                for text in panel.text_elements:
                    if text.character_name is not None and text.character_name not in panel.character_names:
                        raise ValueError("text character must participate in panel")
        return self


class StartGeneration(Closed):
    idempotency_key: UUID


class RegenerateRequest(StartGeneration):
    scene_description: str | None = Field(default=None, min_length=1, max_length=6000)
