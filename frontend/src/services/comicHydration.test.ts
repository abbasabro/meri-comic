import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { comicApi } from './comicApi';
import { contentApi } from './contentApi';
import { generationApi } from './generationApi';
import { creditService } from './creditService';
import { comicService, PanelRegenerationError } from './comicService';
vi.mock('./comicApi', () => ({ comicApi: { get: vi.fn() } }));
vi.mock('./contentApi', () => ({ contentApi: { listCharacters: vi.fn(), listPages: vi.fn(), listPanels: vi.fn(), listPanelCharacters: vi.fn(), listText: vi.fn(), fromText: (text: any) => ({ text: text.content }) } }));
vi.mock('./generationApi', () => ({ generationApi: { assetUrl: vi.fn(), start: vi.fn(), status: vi.fn(), regenerate: vi.fn() } }));
vi.mock('./creditService', () => ({ creditService: { refresh: vi.fn() } }));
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
