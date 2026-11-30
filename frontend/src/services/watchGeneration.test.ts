import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { watchGeneration } from './watchGeneration';
import { ComicProject, GenerationJob } from '../types/comic';
const project = { pageCount: 1, panelsPerPage: [2], pages: [{ panels: [1, 2].map(() => ({ imageUrl: 'local.png', generationStatus: 'completed' })) }] } as ComicProject;
const job = (status: GenerationJob['status'] = 'processing') => ({ jobId: 'existing', currentStage: 'storyboard', status, completedPanels: status === 'completed' ? 2 : 0 }) as GenerationJob;
let stop: (() => void) | undefined;
beforeEach(() => vi.useFakeTimers());
afterEach(() => { stop?.(); vi.useRealTimers(); });
function observe(status = vi.fn().mockResolvedValue(job()), hydrate = vi.fn().mockResolvedValue(project)) {
  const callbacks = { onStatus: vi.fn(), onProject: vi.fn(), onComplete: vi.fn(), onError: vi.fn() };
  stop = watchGeneration({ jobId: 'existing', projectId: 'comic', status, hydrate, ...callbacks });
  return { status, hydrate, ...callbacks };
}
it('keeps polling through nested hydration failures and completes after fresh hydration', async () => {
  const result = observe(vi.fn().mockResolvedValueOnce(job()).mockResolvedValue(job('completed')),
    vi.fn().mockRejectedValueOnce(new Error('stale page')).mockResolvedValue(project));
  await vi.advanceTimersByTimeAsync(8000);
  expect(result.status).toHaveBeenCalledTimes(2);
  expect(result.onComplete).toHaveBeenCalledTimes(1);
  expect(result.onProject).toHaveBeenCalledWith(project);
});
it('reconnects an existing completed job without any generation submission', async () => {
  const result = observe(vi.fn().mockResolvedValue(job('completed')));
  await vi.advanceTimersByTimeAsync(3000);
  expect(result.onComplete).toHaveBeenCalledOnce();
  expect(result.status).toHaveBeenCalledWith('existing');
});
it('bounds final hydration failures and stops terminal polling', async () => {
  const result = observe(vi.fn().mockResolvedValue(job('completed')), vi.fn().mockRejectedValue(new Error('unavailable')));
  await vi.advanceTimersByTimeAsync(60000);
  expect(result.status).toHaveBeenCalledOnce(); expect(result.hydrate).toHaveBeenCalledTimes(3);
  expect(result.onComplete).not.toHaveBeenCalled(); expect(result.onError).toHaveBeenCalledWith(expect.stringContaining('do not generate again'));
});
it('never overlaps status calls while content is pending and ignores disposed responses', async () => {
  let resolve!: (j: GenerationJob) => void;
  const result = observe(vi.fn(() => new Promise<GenerationJob>(r => { resolve = r; })), vi.fn(() => new Promise(() => {})));
  await vi.advanceTimersByTimeAsync(10000);
  expect(result.status).toHaveBeenCalledOnce();
  stop?.(); resolve(job('completed')); await vi.advanceTimersByTimeAsync(20000);
  expect(result.onStatus).not.toHaveBeenCalled(); expect(result.onComplete).not.toHaveBeenCalled();
});
it('bounds transient status read failures with backoff and never opens failed jobs', async () => {
  const result = observe(vi.fn().mockRejectedValue(new Error('network')));
  await vi.advanceTimersByTimeAsync(180000);
  expect(result.status).toHaveBeenCalledTimes(6);
  expect(result.onComplete).not.toHaveBeenCalled();
});
it('preserves failed terminal status and partial content without automatic retry', async () => {
  const result = observe(vi.fn().mockResolvedValue(job('failed')));
  await vi.advanceTimersByTimeAsync(10000);
  expect(result.status).toHaveBeenCalledOnce(); expect(result.onProject).toHaveBeenCalledWith(project);
  expect(result.onComplete).not.toHaveBeenCalled();
});

it('opens persisted partial comic after a successful panel recovery without requiring full-comic regeneration', async () => {
  const partial = { ...project, generationStatus: 'failed', pages: [{ panels: [
    { id: 'target', imageUrl: 'recovered.png', generationStatus: 'completed' }, { imageUrl: '', generationStatus: 'pending' },
  ] }] } as ComicProject;
  const result = observe(vi.fn().mockResolvedValue({ ...job('completed'), jobType: 'panel_regeneration', targetPanelId: 'target' }), vi.fn().mockResolvedValue(partial));
  await vi.advanceTimersByTimeAsync(10000);
  expect(result.onComplete).toHaveBeenCalledOnce(); expect(result.onProject).toHaveBeenCalledWith(partial);
  expect(result.onError).not.toHaveBeenCalledWith(expect.any(String));
});

it('requires the recovered target artwork before opening an incomplete comic', async () => {
  const partial = { ...project, generationStatus: 'failed' } as ComicProject;
  const result = observe(vi.fn().mockResolvedValue({ ...job('completed'), jobType: 'panel_regeneration', targetPanelId: 'unavailable-target' }), vi.fn().mockResolvedValue(partial));
  await vi.advanceTimersByTimeAsync(60000);
  expect(result.onComplete).not.toHaveBeenCalled(); expect(result.hydrate).toHaveBeenCalledTimes(3);
  expect(result.onError).toHaveBeenCalledWith(expect.stringContaining('do not generate again'));
});
