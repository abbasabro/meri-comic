"""Immutable required text cases taken from the approved evaluation plan."""
from dataclasses import dataclass

from ..schemas.storyboard import DialogueLanguage, InputLanguage

ENGLISH_STORY = (
    "A young explorer discovers a mysterious ancient book inside an abandoned castle. "
    "When the book opens, a shadow creature emerges. The explorer must solve the book's "
    "riddle to escape."
)
ROMAN_URDU_STORY = (
    "Ek jawan mohaqqiq ko ek veeran qile ke andar ek pur-asrar qadeem kitaab milti hai. "
    "Jab kitaab khulti hai, to us mein se saaye ki ek makhlooq nikalti hai. Bachne ke liye "
    "mohaqqiq ko kitaab ki paheli hal karni hoti hai."
)


@dataclass(frozen=True)
class TextCase:
    test_id: str
    input_language: InputLanguage
    dialogue_language: DialogueLanguage
    original_story: str
    page_count: int = 3
    panels_per_page: int = 3


REQUIRED_TEXT_CASES = tuple(
    TextCase(
        test_id=f"text-{source.value}-{dialogue.value}",
        input_language=source,
        dialogue_language=dialogue,
        original_story=story,
    )
    for source, story in (
        (InputLanguage.english, ENGLISH_STORY),
        (InputLanguage.roman_urdu, ROMAN_URDU_STORY),
    )
    for dialogue in DialogueLanguage
)

IMAGE_OUTPUTS = (
    "explorer-reference",
    "panel-a-book-discovery",
    "panel-b-shadow-silhouette",
    "panel-c-riddle-escape",
    "panel-b-manual-regeneration",
)
