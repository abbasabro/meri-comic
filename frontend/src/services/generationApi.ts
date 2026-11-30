import { apiRequest } from './apiClient';
import { GenerationJob, GenerationStageId } from '../types/comic';
import { panelState } from './generationState';

interface JobRecord {
  job_type?: GenerationJob['jobType']; target_panel_id?: string | null;
  id: string; comic_id: string; status: GenerationJob['status']; stage: string; progress: number;
  error_message: string | null; total_panels: number; completed_panels: number; failed_panels: number;
  panels?: Array<{ id: string; page_number: number; panel_number: number; generation_status: 'pending' | 'queued' | 'processing' | 'completed' | 'failed' }>;
  started_at: string; completed_at: string | null;
}
const stages: Array<[GenerationStageId, string, string]> = [
  ['story_plan', 'Planning story', 'story_planning'], ['storyboard', 'Creating storyboard', 'storyboarding'],
  ['characters', 'Preparing character references', 'character_preparation'], ['artwork', 'Generating artwork', 'image_generation'],
  ['assembling', 'Assembling pages', 'page_assembly'], ['saving', 'Saving comic', 'saving'],
];
export const generationApi = {
  refine: (story: string, inputLanguage: string, genre: string) => apiRequest<{ original_story: string; refined_story: string }>('/api/v1/ai/refine-story', {
    method: 'POST', body: JSON.stringify({ original_story: story, input_language: inputLanguage, genre }),
  }),
  start: (comicId: string, key: string) => apiRequest<{ job_id: string; comic_id: string }>(`/api/v1/comics/${comicId}/generate`, {
    method: 'POST', body: JSON.stringify({ idempotency_key: key }),
  }),
  regenerate: (panelId: string, scene?: string) => apiRequest<{ job_id: string; comic_id: string }>(`/api/v1/panels/${panelId}/regenerate`, {
    method: 'POST', body: JSON.stringify({ idempotency_key: crypto.randomUUID(), scene_description: scene || null }),
  }),
  async status(id: string): Promise<GenerationJob> {
    const job = await apiRequest<JobRecord>(`/api/v1/generation-jobs/${id}`);
    const current = job.status === 'completed' ? stages.length - 1 : Math.max(0, stages.findIndex(s => s[2] === job.stage));
    return { jobId: job.id, projectId: job.comic_id, jobType: job.job_type, targetPanelId: job.target_panel_id || undefined, status: job.status, error: job.error_message || undefined,
      panelStatuses: job.panels?.map(p => ({ id: p.id, pageNumber: p.page_number, panelNumber: p.panel_number,
        status: panelState(p.generation_status, (job.status === 'queued' || job.status === 'processing') && (!job.target_panel_id || job.target_panel_id === p.id)) })),
      progress: job.progress, failedPanels: job.failed_panels, currentStage: stages[current][0], totalPanels: job.total_panels, completedPanels: job.completed_panels,
      startedAt: job.started_at, completedAt: job.completed_at || undefined,
      stages: stages.map(([id, label], index) => ({ id, label, description: label,
        status: job.status === 'queued' || job.stage === 'failed' ? 'pending' : job.status === 'completed' || index < current ? 'completed' : index === current ? (job.status === 'failed' ? 'failed' : 'in_progress') : 'pending' })),
    };
  },
  latest: (comicId: string) => apiRequest<Array<{ id: string; status: GenerationJob['status'] }>>(`/api/v1/comics/${comicId}/generation-jobs`),
  assetUrl: async (assetId: string) => (await apiRequest<{ url: string }>(`/api/v1/assets/${assetId}/signed-url`)).url,
  async uploadReference(characterId: string, dataUrl: string) {
    const blob = await (await fetch(dataUrl)).blob(); const form = new FormData(); form.append('file', blob, 'reference.png');
    return apiRequest(`/api/v1/characters/${characterId}/reference-image`, { method: 'POST', body: form });
  },
};
