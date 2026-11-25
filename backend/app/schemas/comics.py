from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator
from app.schemas.content import CharacterResponse, TextElementResponse, PanelResponse as ComicPanelResponse, PageResponse as ComicPageResponse


class InputLanguage(str, Enum):
    english = "english"
    roman_urdu = "roman_urdu"
    urdu_script = "urdu_script"


class DialogueLanguage(str, Enum):
    english = "english"
    roman_urdu = "roman_urdu"
    urdu_script = "urdu_script"


class ComicGenre(str, Enum):
    horror = "horror"
    fantasy = "fantasy"
    adventure = "adventure"
    comedy = "comedy"
    drama = "drama"
    educational = "educational"
    science_fiction = "science_fiction"


class ArtStyle(str, Enum):
    western_comic = "western_comic"
    anime_manga = "anime_manga"
    cartoon = "cartoon"
    watercolor = "watercolor"
    semi_realistic = "semi_realistic"


class ReadingDirection(str, Enum):
    ltr = "ltr"
    rtl = "rtl"


class ComicVisibility(str, Enum):
    private = "private"
    public = "public"


class ComicStatus(str, Enum):
    draft = "draft"
    queued = "queued"
    processing = "processing"
    completed = "completed"
    failed = "failed"


class ComicCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(default="Untitled Comic", min_length=1, max_length=200)
    original_story: str = Field(min_length=1, max_length=100_000)
    refined_story: str | None = Field(default=None, max_length=100_000)
    input_language: InputLanguage = InputLanguage.english
    dialogue_language: DialogueLanguage = DialogueLanguage.english
    genre: ComicGenre = ComicGenre.fantasy
    art_style: ArtStyle = ArtStyle.western_comic
    reading_direction: ReadingDirection = ReadingDirection.ltr
    page_count: int = Field(default=3, ge=1, le=5)
    panels_per_page: list[int] = Field(default_factory=lambda: [2, 4, 3], min_length=1, max_length=5)

    @model_validator(mode="after")
    def validate_panel_shape(self):
        if len(self.panels_per_page) != self.page_count:
            raise ValueError("panels_per_page must contain one value per page")
        if any(panel_count < 2 or panel_count > 6 for panel_count in self.panels_per_page):
            raise ValueError("each panels_per_page value must be between 2 and 6")
        return self


class ComicUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=200)
    original_story: str | None = Field(default=None, min_length=1, max_length=100_000)
    refined_story: str | None = Field(default=None, max_length=100_000)
    input_language: InputLanguage | None = None
    dialogue_language: DialogueLanguage | None = None
    genre: ComicGenre | None = None
    art_style: ArtStyle | None = None
    reading_direction: ReadingDirection | None = None
    page_count: int | None = Field(default=None, ge=1, le=5)
    panels_per_page: list[int] | None = Field(default=None, min_length=1, max_length=5)


class ComicResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: UUID
    owner_id: UUID
    title: str
    original_story: str
    refined_story: str | None = None
    input_language: InputLanguage
    dialogue_language: DialogueLanguage
    genre: ComicGenre
    art_style: ArtStyle
    reading_direction: ReadingDirection
    page_count: int
    panels_per_page: list[int]
    visibility: ComicVisibility
    status: ComicStatus
    estimated_credits: int | None = None
    actual_credits: int
    created_at: datetime
    updated_at: datetime
    published_at: datetime | None = None


class ComicListResponse(BaseModel):
    items: list[ComicResponse]
    page: int
    page_size: int
    total: int | None = None


class ComicVisibilityUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    visibility: ComicVisibility


class PublicPanelResponse(ComicPanelResponse):
    characters: list[CharacterResponse] = []
    text_elements: list[TextElementResponse] = []


class PublicPageResponse(ComicPageResponse):
    panels: list[PublicPanelResponse] = []


class PublicComicResponse(ComicResponse):
    characters: list[CharacterResponse] = []
    pages: list[PublicPageResponse] = []
