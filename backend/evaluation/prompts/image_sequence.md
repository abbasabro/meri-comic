# Image evaluation prompt templates

Use only after text results are approved and a reviewer has selected/frozen one canonical explorer description and reference image. Every request is separate and must use the same model/version, image settings, art-style direction, and canonical reference. Do not add dialogue or lettering.

1. **Explorer reference:** Front/three-quarter view, neutral pose, full outfit visible, plain uncluttered background. Use only the approved explorer description.
2. **Panel A:** Explorer discovers the ancient book in the abandoned castle; distinct discovery action and camera angle.
3. **Panel B:** The book opens and a shadow silhouette emerges. Treat it as a non-characterized silhouette; do not establish a creature identity.
4. **Panel C:** Explorer studies the riddle while escaping the creature; distinct action and camera angle.
5. **Manual regeneration:** Choose one panel before seeing outputs (plan recommends B); repeat its original scene description, canonical explorer reference, model, and settings. This is a deliberate additional request, not an automatic retry.

The five outputs comprise one reference, three initial panels, and one manually approved regeneration. No reference image is bundled or fabricated by this harness. Outputs stay local and are never uploaded to Supabase.

This single-explorer run does not establish multi-character consistency. Future evaluation must create a canonical creature reference and score explorer/creature interactions, each character separately and together across scenes, poses, camera angles, and regeneration.
