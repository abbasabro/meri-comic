from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CharacterRole(str, Enum):
    protagonist = "protagonist"
    antagonist = "antagonist"
    supporting = "supporting"


class PanelStatus(str, Enum):
    pending = "pending"
    queued = "queued"
    processing = "processing"
    completed = "completed"
    failed = "failed"


class TextElementType(str, Enum):
    speech_bubble = "speech_bubble"
    narration = "narration"
    caption = "caption"


class CharacterCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=200)
    role: CharacterRole = CharacterRole.supporting
    appearance: str | None = Field(default=None, max_length=10_000)
    hair: str | None = Field(default=None, max_length=2_000)
    eyes: str | None = Field(default=None, max_length=2_000)
    clothing: str | None = Field(default=None, max_length=2_000)
    distinctive_features: str | None = Field(default=None, max_length=2_000)
    personality: str | None = Field(default=None, max_length=5_000)
    abilities: str | None = Field(default=None, max_length=5_000)


class CharacterUpdate(CharacterCreate):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    role: CharacterRole | None = None


class CharacterResponse(CharacterCreate):
    id: UUID
    comic_id: UUID
    created_at: datetime
    updated_at: datetime


class PageCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    page_number: int = Field(ge=1, le=5)


class PageUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    page_number: int | None = Field(default=None, ge=1, le=5)


class PageResponse(PageCreate):
    id: UUID
    comic_id: UUID
    created_at: datetime
    updated_at: datetime


class PanelCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    panel_number: int = Field(ge=1, le=6)
    scene_description: str | None = Field(default=None, max_length=20_000)
    layout_config: dict = Field(default_factory=dict)


class PanelUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    scene_description: str | None = Field(default=None, max_length=20_000)
    layout_config: dict | None = None


class PanelResponse(PanelCreate):
    id: UUID
    page_id: UUID
    image_asset_id: UUID | None = None
    generation_status: PanelStatus
    created_at: datetime
    updated_at: datetime


class PanelCharacterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    character_id: UUID


class PanelCharacterResponse(BaseModel):
    panel_id: UUID
    character_id: UUID


class TextElementCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    element_type: TextElementType
    character_id: UUID | None = None
    content: str = Field(min_length=1, max_length=20_000)
    reading_order: int = Field(default=1, ge=1)
    position_config: dict = Field(default_factory=dict)
    style_config: dict = Field(default_factory=dict)


class TextElementUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    element_type: TextElementType | None = None
    character_id: UUID | None = None
    content: str | None = Field(default=None, min_length=1, max_length=20_000)
    reading_order: int | None = Field(default=None, ge=1)
    position_config: dict | None = None
    style_config: dict | None = None


class TextElementResponse(TextElementCreate):
    id: UUID
    panel_id: UUID
    created_at: datetime
    updated_at: datetime
