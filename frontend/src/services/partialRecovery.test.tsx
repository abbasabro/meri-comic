import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ComicPageArtwork } from '../components/editor/ComicPageArtwork';
import { PanelInspector } from '../components/editor/PanelInspector';
import { ComicPanel, ComicProject } from '../types/comic';
import { hasCompleteArtwork, pageState, panelState } from './generationState';

const panel = (state: ComicPanel['generationStatus']): ComicPanel => ({ id: 'target', panelNumber: 3,
  sceneDescription: 'باغ میں سرگوشی', imageUrl: '', generationStatus: state, characterIds: ['same-character'],
  dialogue: [{ id: 'speech', text: 'یہ آواز کیسی ہے؟', speakerName: 'علی', type: 'whisper', x: 50, y: 30 }],
  captions: [{ id: 'narration', text: 'رات خاموش تھی۔', position: 'top-left' }],
});

it.each(['pending', 'failed'] as const)('renders %s recovery with explicit cost and preserves Urdu/RTL overlays', state => {
  const p = panel(state);
  const canvas = renderToStaticMarkup(<ComicPageArtwork page={{ id: 'page', pageNumber: 2, panels: [p] }} readingDirection="rtl" preview />);
  expect(canvas).toContain(state === 'pending' ? 'Artwork not generated' : 'Artwork generation failed');
  expect(canvas).not.toContain('Artwork queued'); expect(canvas).toContain('dir="rtl"');
  expect(canvas).toContain('یہ آواز کیسی ہے؟'); expect(canvas).toContain('رات خاموش تھی۔');
  const noop = () => {};
  const inspector = renderToStaticMarkup(<PanelInspector panel={p} characters={[]} availableCredits={68}
    onUpdateSceneDescription={noop} onAddDialogue={noop} onUpdateDialogue={noop} onDeleteDialogue={noop}
    onAddCaption={noop} onUpdateCaption={noop} onDeleteCaption={noop} onRegeneratePanel={async () => {}} isRegenerating={false} />);
  expect(inspector).toContain(state === 'pending' ? 'Generate Missing Panel (2 Cr)' : 'Retry Panel (2 Cr)');
  expect(inspector).toContain('Cost: 2 Credits');
});

it('allows queued/processing display only for active work and marks partial pages incomplete', () => {
  expect(panelState('pending', false)).toBe('pending'); expect(panelState('queued', false)).toBe('pending');
  expect(panelState('processing', false)).toBe('failed'); expect(panelState('processing', true)).toBe('processing');
  expect(pageState([panel('pending')], false)).toBe('failed'); expect(pageState([panel('pending')], true)).toBe('failed');
  expect(pageState([panel('queued')], true)).toBe('queued');
});

it('requires the full expected artwork shape before publication after last-panel completion', () => {
  const complete = { ...panel('completed'), panelNumber: 1, imageUrl: 'existing.png' };
  const missing = { ...panel('pending'), panelNumber: 2 };
  const project = { pageCount: 1, panelsPerPage: [2], pages: [{ pageNumber: 1, panels: [complete, missing] }] } as ComicProject;
  expect(hasCompleteArtwork(project)).toBe(false);
  const recovered = { ...project, pages: [{ pageNumber: 1, panels: [complete, { ...missing, imageUrl: 'new.png', generationStatus: 'completed' as const }] }] } as ComicProject;
  expect(hasCompleteArtwork(recovered)).toBe(true);
  expect(hasCompleteArtwork({ ...recovered, pageCount: 2 })).toBe(false);
});
