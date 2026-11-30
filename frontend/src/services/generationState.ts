import { ComicPanel, ComicProject } from '../types/comic';

/** Display normalization only. Persisted attempts/jobs are never rewritten. */
export function panelState(state: ComicPanel['generationStatus'], active: boolean): ComicPanel['generationStatus'] {
  if (state === 'pending' || state === 'queued') return active ? 'queued' : 'pending';
  if (state === 'processing' && !active) return 'failed';
  return state;
}

export function pageState(panels: ComicPanel[], active: boolean) {
  if (panels.length && panels.every(p => p.imageUrl && p.generationStatus === 'completed')) return 'completed';
  if (active && panels.some(p => p.generationStatus === 'processing')) return 'processing';
  if (active && panels.some(p => p.generationStatus === 'queued')) return 'queued';
  return 'failed'; // Incomplete page; pending panels remain unattempted.
}

export function hasCompleteArtwork(project: ComicProject) {
  return project.pages.length === project.pageCount && project.pages.length > 0 &&
    project.panelsPerPage.length === project.pageCount &&
    project.pages.every((page, i) => page.pageNumber === i + 1 && page.panels.length === project.panelsPerPage[i] &&
      page.panels.every((panel, n) => panel.panelNumber === n + 1 && panel.imageUrl && panel.generationStatus === 'completed'));
}

export const panelPlaceholder = (state: ComicPanel['generationStatus']) => ({
  pending: 'Artwork not generated', failed: 'Artwork generation failed',
  queued: 'Artwork queued', processing: 'Generating artwork…', completed: 'Artwork unavailable',
})[state];
