import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ComicPageArtwork } from './ComicPageArtwork';
import { normalizedCoordinate, boundedCenter } from './SpeechBubbleOverlay';
import { ComicPage } from '../../types/comic';
it('uses complete intrinsic artwork in the same ordered composition for all modes', () => {
  const page = { id: 'page', pageNumber: 1, panels: [2, 1].map(n => ({ id: String(n), panelNumber: n, imageUrl: `/fixture-${n}.png`, sceneDescription: 'Scene', characterIds: [], generationStatus: 'completed' as const, dialogue: [], captions: [] })) } as ComicPage;
  const preview = renderToStaticMarkup(<ComicPageArtwork page={page} readingDirection="rtl" preview />);
  const editor = renderToStaticMarkup(<ComicPageArtwork page={page} readingDirection="rtl" onSelectPanel={() => {}} />);
  for (const html of [preview, editor]) {
    expect(html).toContain('h-auto object-contain'); expect(html).not.toContain('object-cover');
    expect(html).toContain('dir="rtl"'); expect(html.indexOf('data-panel="1"')).toBeLessThan(html.indexOf('data-panel="2"'));
  }
  expect(preview).not.toContain('Select panel'); expect(editor).toContain('Select panel');
});
it('clamps display coordinates without mutating stored coordinates', () => {
  const stored = { x: 0, y: 100 };
  expect(boundedCenter(stored.x, 100, 400)).toBe(14.5);
  expect(boundedCenter(stored.y, 100, 400)).toBe(85.5);
  expect(normalizedCoordinate(NaN)).toBe(50); expect(normalizedCoordinate(-3)).toBe(0);
  expect(stored).toEqual({ x: 0, y: 100 });
});


it.each([2, 3, 4, 5, 6])('renders all %i independent panels in the same thumbnail/reader order', count => {
  const page = { id: 'page', pageNumber: 1, panels: Array.from({ length: count }, (_, n) => ({ id: String(n), panelNumber: n + 1, imageUrl: `image-${n}.png`, sceneDescription: 'Scene', characterIds: [], generationStatus: 'completed' as const, dialogue: [], captions: [] })) };
  const html = renderToStaticMarkup(<ComicPageArtwork page={page} readingDirection="ltr" preview />);
  expect((html.match(/data-panel=/g) || []).length).toBe(count);
});
