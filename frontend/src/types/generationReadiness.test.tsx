import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { SettingsStepSchema } from './schemas';
import { toComicPayload } from '../services/comicApi';
import { SpeechBubbleOverlay } from '../components/editor/SpeechBubbleOverlay';

const base = { title: 'Story', originalStory: 'A synthetic story.', refinedStory: '', genre: 'Fantasy' as const,
  artStyle: 'Cartoon' as const, readingDirection: 'rtl' as const, pageCount: 2, panelsPerPage: [2, 3] };

it('preserves every independent input/output language combination', () => {
  for (const inputLanguage of ['english', 'roman_urdu', 'urdu_script'] as const) {
    for (const dialogueLanguage of ['english', 'roman_urdu', 'urdu_script'] as const) {
      const project = { ...base, inputLanguage, dialogueLanguage };
      expect(SettingsStepSchema.parse(project).panelsPerPage).toEqual([2, 3]);
      expect(toComicPayload(project)).toMatchObject({ input_language: inputLanguage, dialogue_language: dialogueLanguage, panels_per_page: [2, 3] });
    }
  }
});

it('rejects missing/unexpected independent counts and invalid boundaries', () => {
  for (const change of [{ panelsPerPage: [2] }, { panelsPerPage: [2, 3, 4] }, { panelsPerPage: [1, 3] }, { panelsPerPage: [2, 7] }, { pageCount: 6 }]) {
    expect(SettingsStepSchema.safeParse({ ...base, dialogueLanguage: 'english', ...change }).success).toBe(false);
  }
});

it.each(['ltr', 'rtl'] as const)('keeps mixed lettering direction independent from %s panel order', readingDirection => {
  const html = renderToStaticMarkup(<SpeechBubbleOverlay isRtl={readingDirection === 'rtl'}
    dialogue={[{ id: 'bubble', text: 'یہ کتاب OpenAI کی ہے؟', speakerName: 'Sam', type: 'speech', x: 50, y: 20 }]}
    captions={[{ id: 'caption', text: 'Agli subah, 9 AM.', position: 'top-right' }]} />);
  expect(html).toContain('font-urdu'); expect(html).toContain('dir="auto"');
  expect(html).toContain('<bdi>Sam</bdi>'); expect(html).toContain('comic-lettering');
  expect(html).not.toContain('scaleX');
});
