# Required text evaluation prompt

Use this prompt once for each required language pair. Substitute only the three marked values: `{input_language}`, `{dialogue_language}`, and `{original_story}`. The fixed values come from `scripts/cases.py`. Do not change the story between cases.

```text
You are preparing a structured comic storyboard for an evaluation. Return exactly one JSON object matching the supplied evaluation schema. Do not use markdown fences, add commentary, omit fields, or add fields. Do not silently repair invalid content.

Input language: {input_language}
Dialogue language: {dialogue_language}
Original story (preserve this exact string in original_story; do not translate, normalize, correct, or paraphrase it):
{original_story}

Refine the story into a clear comic-ready retelling while preserving its characters, setting, discovery, creature reveal, riddle, and escape objective. Extract the explorer and shadow creature. Give stable visual/personality/ability fields; mark facts not specified in the source as unknown or unspecified rather than presenting inventions as facts. Produce exactly 3 pages with exactly 3 panels on each page. Every panel needs ordered panel_number, a concrete scene_description, participating character_names, camera_and_composition, and structured text_elements. Dialogue must use the requested dialogue language and script. Use only supported role, text element, language, and art style enums. Include all required nullable fields and empty arrays where appropriate. Use western_comic art style.

For every text_element, return a style_config object containing every one of these keys (never omit a key and never add keys): shot_type, camera_angle, lighting, mood, color_palette. Each value may be JSON null when not applicable. Otherwise use only: shot_type = extreme_wide, wide, medium, close_up, extreme_close_up; camera_angle = eye_level, low_angle, high_angle, overhead, dutch_angle; lighting = natural, dramatic, soft, backlit, low_key, high_key; mood = tense, mysterious, peaceful, dramatic, joyful, dark, hopeful; color_palette = warm, cool, monochrome, muted, vibrant, dark. Describe visual framing/direction only; keep dialogue text in content.

Return original_story exactly as provided, separately from refined_story. No consistency claim can replace reviewer scoring.
```

The evaluation harness does not call a model unless a future provider adapter is explicitly added and an operator opts into live execution.
