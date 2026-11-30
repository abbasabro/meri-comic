import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from './apiClient';
import { generationApi } from './generationApi';

vi.mock('./apiClient', () => ({ apiRequest: vi.fn() }));
const request = vi.mocked(apiRequest);
beforeEach(() => request.mockReset());

describe('production generation integration', () => {
  it('sends the exact original and independent input language to refinement', async () => {
    request.mockResolvedValueOnce({ original_story: '  Asal kahani\n ', refined_story: 'Refined' });
    await generationApi.refine('  Asal kahani\n ', 'roman_urdu', 'Fantasy');
    expect(request).toHaveBeenCalledWith('/api/v1/ai/refine-story', {
      method: 'POST', body: JSON.stringify({ original_story: '  Asal kahani\n ', input_language: 'roman_urdu', genre: 'Fantasy' }),
    });
  });

  it('starts one logical job with the supplied idempotency key', async () => {
    request.mockResolvedValueOnce({ job_id: 'job', comic_id: 'comic' });
    await generationApi.start('comic', 'same-request-key');
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('/api/v1/comics/comic/generate', {
      method: 'POST', body: '{"idempotency_key":"same-request-key"}',
    });
  });

  it('shows server stage and completion counts without advancing simulated progress', async () => {
    const backend = { id: 'job', comic_id: 'comic', status: 'processing', stage: 'image_generation', progress: 55,
      error_message: null, total_panels: 5, completed_panels: 2, failed_panels: 0, started_at: 'now', completed_at: null };
    request.mockResolvedValue(backend);
    const first = await generationApi.status('job');
    const second = await generationApi.status('job');
    expect(first).toEqual(second);
    expect(first.currentStage).toBe('artwork');
    expect(first.completedPanels).toBe(2);
    expect(first.totalPanels).toBe(5);
    expect(first.stages.find(s => s.id === 'artwork')?.status).toBe('in_progress');
  });
});


it('keeps queued stages pending and uses authoritative individual panel states', async () => {
  request.mockResolvedValue({ id: 'job', comic_id: 'comic', status: 'queued', stage: 'queued', progress: 0,
    total_panels: 2, completed_panels: 0, failed_panels: 0, panels: [{ id: 'panel', page_number: 1, panel_number: 1, generation_status: 'pending' }] });
  const result = await generationApi.status('job');
  expect(result.stages.every(s => s.status === 'pending')).toBe(true);
  expect(result.panelStatuses?.[0].status).toBe('queued');
  expect(result.progress).toBe(0);
});
it('maps completed terminal progress to completed stages', async () => {
  request.mockResolvedValue({ id: 'job', comic_id: 'comic', status: 'completed', stage: 'completed', progress: 100,
    total_panels: 2, completed_panels: 2, failed_panels: 0 });
  const result = await generationApi.status('job');
  expect(result.currentStage).toBe('saving'); expect(result.stages.every(s => s.status === 'completed')).toBe(true);
});

it('preserves unattempted vs failed terminal panel states after refresh', async () => {
  request.mockResolvedValue({ id: 'job', comic_id: 'comic', status: 'failed', stage: 'failed', progress: 62,
    total_panels: 5, completed_panels: 3, failed_panels: 1,
    panels: ['completed', 'completed', 'completed', 'failed', 'pending'].map((state, n) => ({ id: String(n), page_number: n < 2 ? 1 : 2, panel_number: n + 1, generation_status: state })) });
  for (let refresh = 0; refresh < 2; refresh++) {
    const result = await generationApi.status('job');
    expect(result.status).toBe('failed'); expect(result.progress).toBe(62);
    expect(result.panelStatuses?.map(p => p.status)).toEqual(['completed', 'completed', 'completed', 'failed', 'pending']);
    expect(result.stages.some(s => s.status === 'in_progress')).toBe(false);
  }
});

it('never queues unrelated missing panels during single-panel recovery', async () => {
  request.mockResolvedValue({ id: 'recovery', comic_id: 'comic', job_type: 'panel_regeneration', target_panel_id: 'target', status: 'queued', stage: 'queued', progress: 0,
    panels: ['target', 'unattempted'].map(id => ({ id, page_number: 2, panel_number: 1, generation_status: 'pending' })) });
  const result = await generationApi.status('recovery');
  expect(result.panelStatuses?.map(p => p.status)).toEqual(['queued', 'pending']);
  expect(result.jobType).toBe('panel_regeneration'); expect(result.targetPanelId).toBe('target');
});
