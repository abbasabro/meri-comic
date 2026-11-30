import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { comicApi } from './comicApi';
import { contentApi } from './contentApi';
import { generationApi } from './generationApi';
import { creditService } from './creditService';
import { comicService, PanelRegenerationError } from './comicService';
vi.mock('./comicApi', () => ({ comicApi: { get: vi.fn() } }));
vi.mock('./contentApi', () => ({ contentApi: { listCharacters: vi.fn(), listPages: vi.fn(), listPanels: vi.fn(), listPanelCharacters: vi.fn(), listText: vi.fn(), fromText: (text: any) => ({ text: text.content }) } }));
vi.mock('./generationApi', () => ({ generationApi: { assetUrl: vi.fn(), start: vi.fn(), status: vi.fn(), regenerate: vi.fn() } }));
vi.mock('./creditService', () => ({ creditService: { refresh: vi.fn(), getAccount: vi.fn() } }));
beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks();
  vi.mocked(comicApi.get).mockResolvedValue({ id: 'comic', pageCount: 1, panelsPerPage: [2] } as any);
  vi.mocked(contentApi.listCharacters).mockResolvedValue([]);
  vi.mocked(contentApi.listPages).mockResolvedValue([{ id: 'actual-page', page_number: 1 }] as any);
  vi.mocked(contentApi.listPanels).mockResolvedValue([{ id: 'panel', panel_number: 1, image_asset_id: 'asset', generation_status: 'completed' }] as any);
  vi.mocked(contentApi.listPanelCharacters).mockResolvedValue([]);
  vi.mocked(contentApi.listText).mockResolvedValue([{ element_type: 'narration', content: 'Persisted narration' }] as any);
  vi.mocked(generationApi.assetUrl).mockResolvedValue('/mock-artwork.png');
});

it.each([[2], [2, 3], [2, 4, 3], [6, 6, 6, 6, 6]].map(counts => ({ counts })))('hydrates exact independent counts after repeated reads: $counts', async ({ counts }) => {
  vi.mocked(comicApi.get).mockResolvedValue({ id: 'comic', pageCount: counts.length, panelsPerPage: counts, readingDirection: 'rtl' } as any);
  vi.mocked(contentApi.listPages).mockResolvedValue(counts.map((_, n) => ({ id: `page-${n}`, page_number: n + 1 })).reverse() as any);
  vi.mocked(contentApi.listPanels).mockImplementation(async id => counts[Number(id.split('-')[1])]
    ? Array.from({ length: counts[Number(id.split('-')[1])] }, (_, n) => ({ id: `${id}-${n}`, panel_number: n + 1, image_asset_id: 'asset', generation_status: 'completed' })).reverse() as any : []);
  for (let read = 0; read < 2; read++) {
    const result = await comicService.getProjectById('comic');
    expect(result?.pages.map(p => p.panels.length)).toEqual(counts);
    expect(result?.pages.map(p => p.pageNumber)).toEqual(counts.map((_, n) => n + 1));
    result?.pages.forEach(page => expect(page.panels.map(p => p.panelNumber)).toEqual(page.panels.map((_, n) => n + 1)));
  }
  expect(generationApi.start).not.toHaveBeenCalled(); expect(generationApi.regenerate).not.toHaveBeenCalled();
});

it.each([{ counts: [2], credits: 6 }, { counts: [2, 3], credits: 12 }, { counts: [2, 4, 3], credits: 20 }, { counts: [6, 6, 6, 6, 6], credits: 62 }])('estimates $credits credits for $counts', async ({ counts, credits }) => {
  vi.mocked(creditService.getAccount).mockResolvedValue({ balance: 90 } as any);
  const result = await comicService.getCreditBreakdown({ panelsPerPage: counts } as any);
  expect(result.totalEstimated).toBe(credits);
});

it('refuses missing-artwork retry on a successful panel', async () => {
  vi.mocked(generationApi.status).mockResolvedValue({ projectId: 'comic', status: 'failed' } as any);
  await expect(comicService.retryFailedPanel('job', 1, 1)).rejects.toThrow('missing artwork');
  expect(generationApi.regenerate).not.toHaveBeenCalled();
});
afterEach(() => vi.useRealTimers());
it('refreshes replaced page IDs and hydrates existing artwork/text without generating', async () => {
  vi.mocked(contentApi.listPages).mockResolvedValueOnce([{ id: 'stale-page', page_number: 1 }] as any);
  vi.mocked(contentApi.listPanels).mockRejectedValueOnce({ status: 404 });
  const promise = comicService.getProjectById('comic');
  await vi.advanceTimersByTimeAsync(1000);
  const result = await promise;
  expect(contentApi.listPanels).toHaveBeenNthCalledWith(1, 'stale-page');
  expect(contentApi.listPanels).toHaveBeenNthCalledWith(2, 'actual-page');
  expect(result?.pages[0].panels[0].imageUrl).toBe('/mock-artwork.png');
  expect(result?.pages[0].panels[0].captions[0].text).toBe('Persisted narration');
  expect(generationApi.start).not.toHaveBeenCalled();
});
it('returns null only when the parent comic itself is missing', async () => {
  vi.mocked(comicApi.get).mockRejectedValueOnce({ status: 404 });
  expect(await comicService.getProjectById('missing')).toBeNull();
});
it('bounds stale-page retries and surfaces a content failure', async () => {
  vi.mocked(contentApi.listPanels).mockRejectedValue({ status: 404 });
  const promise = comicService.getProjectById('comic');
  const asserted = expect(promise).rejects.toMatchObject({ status: 404 });
  await vi.advanceTimersByTimeAsync(1000); await asserted;
  expect(contentApi.listPages).toHaveBeenCalledTimes(3); expect(generationApi.start).not.toHaveBeenCalled();
});
it('refreshes shared credits after job reservation without submitting again', async () => {
  const values = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => values.get(k), setItem: (k: string, v: string) => values.set(k, v), removeItem: (k: string) => values.delete(k) });
  vi.mocked(generationApi.start).mockResolvedValue({ job_id: 'job', comic_id: 'comic' });
  vi.mocked(generationApi.status).mockResolvedValue({ jobId: 'job', status: 'processing' } as any);
  await comicService.startGenerationJob({ id: 'comic' } as any);
  expect(generationApi.start).toHaveBeenCalledOnce(); expect(creditService.refresh).toHaveBeenCalledOnce();
  vi.unstubAllGlobals();
});


it('rehydrates replacement signed URL before reporting an inconsistent failed regeneration', async () => {
  vi.mocked(generationApi.regenerate).mockResolvedValueOnce({ job_id: 'regeneration', comic_id: 'comic' });
  vi.mocked(generationApi.status).mockResolvedValueOnce({ status: 'failed', error: 'Finalization failed' } as any);
  vi.mocked(contentApi.listPanels).mockResolvedValueOnce([{ id: 'panel', panel_number: 1, image_asset_id: 'original', generation_status: 'completed' }] as any)
    .mockResolvedValueOnce([{ id: 'panel', panel_number: 1, image_asset_id: 'replacement', generation_status: 'completed' }] as any);
  vi.mocked(generationApi.assetUrl).mockImplementation(async id => `/${id}.png`);
  const error = await comicService.regeneratePanel('comic', 1, 1).catch(e => e);
  expect(error).toBeInstanceOf(PanelRegenerationError);
  expect(error.panel.imageUrl).toBe('/replacement.png');
  expect(error.panel.captions[0].text).toBe('Persisted narration');
  expect(error.message).toContain('still reported failed');
  expect(generationApi.regenerate).toHaveBeenCalledOnce();
  expect(creditService.refresh).toHaveBeenCalledTimes(2);
});
it('returns a refreshed successful panel even when balance is temporarily unavailable', async () => {
  vi.mocked(generationApi.regenerate).mockResolvedValueOnce({ job_id: 'regeneration', comic_id: 'comic' });
  vi.mocked(generationApi.status).mockResolvedValueOnce({ status: 'completed' } as any);
  vi.mocked(generationApi.assetUrl).mockResolvedValue('/replacement.png');
  const result = await comicService.regeneratePanel('comic', 1, 1);
  expect(result.panel.imageUrl).toBe('/replacement.png'); expect(result.remainingCredits).toBeNull();
  expect(generationApi.regenerate).toHaveBeenCalledOnce();
});
it('rehydrates original artwork and overlays after rejected atomic finalization', async () => {
  vi.mocked(generationApi.regenerate).mockResolvedValueOnce({ job_id: 'failed-finalization', comic_id: 'comic' });
  vi.mocked(generationApi.status).mockResolvedValueOnce({ status: 'failed', error: 'Database finalization rejected' } as any);
  vi.mocked(generationApi.assetUrl).mockResolvedValue('/original.png');
  const error = await comicService.regeneratePanel('comic', 1, 1).catch(e => e);
  expect(error).toBeInstanceOf(PanelRegenerationError);
  expect(error.panel.imageUrl).toBe('/original.png');
  expect(error.panel.captions[0].text).toBe('Persisted narration');
  expect(error.message).toContain('Database finalization rejected');
  expect(generationApi.regenerate).toHaveBeenCalledOnce();
});
it('surfaces deployment readiness rejection and allows read-only hydration', async () => {
  vi.mocked(generationApi.regenerate).mockRejectedValueOnce(new Error('AI generation is blocked: database deployment is not ready'));
  const error = await comicService.regeneratePanel('comic', 1, 1).catch(e => e);
  expect(error.message).toContain('database deployment is not ready');
  expect(error.panel.imageUrl).toBe('/mock-artwork.png');
  expect(generationApi.status).not.toHaveBeenCalled();
  await comicService.getProjectById('comic');
  expect(generationApi.regenerate).toHaveBeenCalledOnce();
  expect(generationApi.start).not.toHaveBeenCalled();
});
it('does not resubmit paid generation when completed-panel hydration fails', async () => {
  vi.mocked(generationApi.regenerate).mockResolvedValueOnce({ job_id: 'regeneration', comic_id: 'comic' });
  vi.mocked(generationApi.status).mockResolvedValueOnce({ status: 'completed' } as any);
  vi.mocked(comicApi.get).mockResolvedValueOnce({ id: 'comic' } as any).mockRejectedValue(new Error('read unavailable'));
  await expect(comicService.regeneratePanel('comic', 1, 1)).rejects.toBeInstanceOf(PanelRegenerationError);
  expect(generationApi.regenerate).toHaveBeenCalledOnce(); expect(creditService.refresh).toHaveBeenCalledTimes(2);
});

it.each(['pending', 'failed'] as const)('recovers %s artwork through atomic regeneration and reloads parent completion', async initial => {
  vi.mocked(comicApi.get).mockResolvedValueOnce({ id: 'comic', pageCount: 1, panelsPerPage: [2], readingDirection: 'rtl', generationStatus: 'failed' } as any)
    .mockResolvedValue({ id: 'comic', pageCount: 1, panelsPerPage: [2], readingDirection: 'rtl', generationStatus: 'completed' } as any);
  const good = { id: 'untouched', panel_number: 1, image_asset_id: 'existing', generation_status: 'completed' };
  vi.mocked(contentApi.listPanels).mockResolvedValueOnce([good, { id: 'missing', panel_number: 2, image_asset_id: null, generation_status: initial, scene_description: 'باغ میں سرگوشی' }] as any)
    .mockResolvedValue([good, { id: 'missing', panel_number: 2, image_asset_id: 'new-artwork', generation_status: 'completed', scene_description: 'باغ میں سرگوشی' }] as any);
  vi.mocked(contentApi.listText).mockResolvedValue([{ element_type: 'narration', content: 'یہ آواز کیسی ہے؟' }] as any);
  vi.mocked(generationApi.assetUrl).mockImplementation(async id => `/${id}.png`);
  vi.mocked(generationApi.regenerate).mockResolvedValue({ job_id: 'recovery', comic_id: 'comic' });
  vi.mocked(generationApi.status).mockResolvedValue({ status: 'completed' } as any);
  const result = await comicService.regeneratePanel('comic', 1, 2);
  expect(generationApi.regenerate).toHaveBeenCalledExactlyOnceWith('missing', undefined);
  expect(result.project.generationStatus).toBe('completed'); expect(result.project.readingDirection).toBe('rtl');
  expect(result.panel.captions[0].text).toBe('یہ آواز کیسی ہے؟');
  expect(result.panel.sceneDescription).toBe('باغ میں سرگوشی');
  expect(result.project.pages[0].panels[0].imageUrl).toBe('/existing.png');
  expect(result.panel.imageUrl).toBe('/new-artwork.png'); expect(result.creditsCharged).toBe(2);
  expect(contentApi.listText).toHaveBeenCalled(); expect(generationApi.start).not.toHaveBeenCalled();
});

it('rejects simultaneous recovery submissions before any duplicate POST', async () => {
  let release!: (p: any) => void;
  const read = vi.spyOn(comicService, 'getProjectById').mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
  try {
    const first = comicService.regeneratePanel('comic', 1, 1);
    await expect(comicService.regeneratePanel('comic', 1, 1)).rejects.toThrow('already in progress');
    vi.mocked(generationApi.regenerate).mockResolvedValue({ job_id: 'recovery', comic_id: 'comic' });
    vi.mocked(generationApi.status).mockResolvedValue({ status: 'completed' } as any);
    release({ pages: [{ pageNumber: 1, panels: [{ id: 'panel', panelNumber: 1, imageUrl: '', generationStatus: 'pending' }] }] });
    await first;
    expect(generationApi.regenerate).toHaveBeenCalledOnce();
  } finally { read.mockRestore(); }
});

it('reloads an already recovered panel on a stale recovery click without another paid POST', async () => {
  const result = await comicService.regeneratePanel('comic', 1, 1, undefined, true);
  expect(result.panel.imageUrl).toBe('/mock-artwork.png'); expect(result.creditsCharged).toBe(0);
  expect(generationApi.regenerate).not.toHaveBeenCalled(); expect(generationApi.start).not.toHaveBeenCalled();
});

it('shows inactive pending panels honestly after failure and browser-style refresh', async () => {
  vi.mocked(comicApi.get).mockResolvedValue({ id: 'comic', generationStatus: 'failed', readingDirection: 'rtl' } as any);
  vi.mocked(contentApi.listPanels).mockResolvedValue([
    { id: 'saved', panel_number: 1, image_asset_id: 'asset', generation_status: 'completed' },
    { id: 'attempted', panel_number: 2, image_asset_id: null, generation_status: 'failed' },
    { id: 'unattempted', panel_number: 3, image_asset_id: null, generation_status: 'pending' },
  ] as any);
  for (let refresh = 0; refresh < 2; refresh++) {
    const project = await comicService.getProjectById('comic');
    expect(project?.generationStatus).toBe('failed');
    expect(project?.pages[0].panels.map(p => p.generationStatus)).toEqual(['completed', 'failed', 'pending']);
  }
  expect(generationApi.regenerate).not.toHaveBeenCalled(); expect(generationApi.start).not.toHaveBeenCalled();
});

it('allows the progress recovery action for unattempted artwork without replaying the full comic', async () => {
  vi.mocked(comicApi.get).mockResolvedValue({ id: 'comic', generationStatus: 'failed' } as any);
  vi.mocked(contentApi.listPanels).mockResolvedValue([{ id: 'panel', panel_number: 1, generation_status: 'pending', image_asset_id: null }] as any);
  vi.mocked(generationApi.status).mockResolvedValueOnce({ projectId: 'comic', status: 'failed' } as any)
    .mockResolvedValueOnce({ jobId: 'recovery', status: 'queued' } as any);
  vi.mocked(generationApi.regenerate).mockResolvedValue({ job_id: 'recovery', comic_id: 'comic' });
  expect((await comicService.retryFailedPanel('failed-job', 1, 1)).jobId).toBe('recovery');
  expect(generationApi.regenerate).toHaveBeenCalledExactlyOnceWith('panel');
  expect(generationApi.start).not.toHaveBeenCalled();
});
