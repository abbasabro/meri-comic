/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Meri Comic — Authenticated Production Services
 * Real generation, persistence, and credit reads use FastAPI.
 */

import {
  ComicProject,
  ComicPage,
  ComicPanel,
  Character,
  DialogueBubble,
  NarrationCaption,
  CreditBreakdown,
  CreditTransaction,
  GenerationJob,
  GenerationStageId,
  User,
  ProjectVisibility
} from '../types/comic';
import { comicApi } from './comicApi';
import { contentApi } from './contentApi';
import { generationApi } from './generationApi';
import { creditService } from './creditService';
import { apiRequest } from './apiClient';
import { getSupabaseClient } from '../lib/supabase';
import { panelState } from './generationState';

export interface RefineStoryRequest {
  story: string;
  genre: string;
  inputLanguage: string;
}

export interface RefineStoryResponse {
  isMock: boolean;
  refinedStory: string;
  notes: string;
  proposedActs: { act: number; title: string; summary: string }[];
}

export interface CostEstimateRequest {
  pageCount: number;
  panelsPerPage: number[];
  characterCount: number;
}

export class PanelRegenerationError extends Error {
  constructor(message: string, public readonly panel?: ComicPanel, public readonly jobId?: string) {
    super(message); this.name = 'PanelRegenerationError';
  }
}

/** Merge server IDs into a newer in-flight editor draft without losing keystrokes. */
export function mergePersistedIds(current: ComicProject, snapshot: ComicProject, saved: ComicProject): ComicProject {
  const ids = new Map<string, string>();
  snapshot.pages.forEach((page, i) => {
    ids.set(page.id, saved.pages[i].id);
    page.panels.forEach((panel, n) => {
      const persisted = saved.pages[i].panels[n]; ids.set(panel.id, persisted.id);
      panel.dialogue.forEach((text, t) => ids.set(text.id, persisted.dialogue[t].id));
      panel.captions.forEach((text, t) => ids.set(text.id, persisted.captions[t].id));
    });
  });
  return { ...current, pages: current.pages.map(page => ({ ...page, id: ids.get(page.id) || page.id,
    panels: page.panels.map(panel => ({ ...panel, id: ids.get(panel.id) || panel.id,
      dialogue: panel.dialogue.map(text => ({ ...text, id: ids.get(text.id) || text.id })),
      captions: panel.captions.map(text => ({ ...text, id: ids.get(text.id) || text.id })),
    })) })) };
}

export interface IComicService {
  getCurrentUser(): Promise<User>;
  updateUser(updates: Partial<User>): Promise<User>;
  getCreditBreakdown(request: CostEstimateRequest): Promise<CreditBreakdown>;
  getCreditHistory(): Promise<CreditTransaction[]>;

  // Story refinement
  refineStory(request: RefineStoryRequest): Promise<RefineStoryResponse>;

  // Projects
  getProjects(filter?: { visibility?: ProjectVisibility }): Promise<ComicProject[]>;
  getProjectById(id: string): Promise<ComicProject | null>;
  createProject(project: Pick<ComicProject, 'title' | 'originalStory' | 'refinedStory' | 'inputLanguage' | 'dialogueLanguage' | 'genre' | 'artStyle' | 'readingDirection' | 'pageCount' | 'panelsPerPage'>): Promise<ComicProject>;
  persistDraftContent(projectId: string, characters: Character[], pageCount: number, panelsPerPage: number[]): Promise<void>;
  saveProject(project: ComicProject): Promise<ComicProject>;
  duplicateProject(id: string): Promise<ComicProject>;
  deleteProject(id: string): Promise<boolean>;
  setProjectVisibility(id: string, visibility: ProjectVisibility): Promise<ComicProject>;

  // Generation Job
  startGenerationJob(project: ComicProject): Promise<GenerationJob>;
  getJobStatus(jobId: string): Promise<GenerationJob>;
  retryFailedPanel(jobId: string, pageNumber: number, panelNumber: number): Promise<GenerationJob>;
  cancelGenerationJob(jobId: string): Promise<boolean>;

  // Panel Editor Operations
  regeneratePanel(
    projectId: string,
    pageNumber: number,
    panelNumber: number,
    promptOverride?: string,
    missingOnly?: boolean
  ): Promise<{ panel: ComicPanel; project: ComicProject; creditsCharged: number; remainingCredits: number | null }>;

  // Uploads
  uploadReferenceImage(file: File): Promise<{ imageId: string; previewUrl: string }>;
}

class ComicServiceImpl implements IComicService {
  private panelRequests = new Set<string>();

  private async withPanelRequest<T>(projectId: string, action: () => Promise<T>): Promise<T> {
    if (this.panelRequests.has(projectId)) throw new Error('A panel generation request is already in progress for this comic.');
    this.panelRequests.add(projectId);
    try { return await action(); }
    finally { this.panelRequests.delete(projectId); }
  }
  public resetToSeedData() {
    throw new Error('Demo reset does not modify persisted comics.');
  }

  async getCurrentUser(): Promise<User> {
    const [identity, credits] = await Promise.all([apiRequest<{ id: string; email: string; display_name?: string }>('/api/v1/auth/me'), creditService.getAccount()]);
    return { id: identity.id, email: identity.email, displayName: identity.display_name || 'Comic creator', availableCredits: credits.balance };
  }

  async updateUser(updates: Partial<User>): Promise<User> {
    const { error } = await getSupabaseClient().auth.updateUser({ data: { display_name: updates.displayName } });
    if (error) throw error;
    return { ...await this.getCurrentUser(), ...updates };
  }

  async getCreditBreakdown(request: CostEstimateRequest): Promise<CreditBreakdown> {
    const credits = await creditService.getAccount();
    const artworkPanels = request.panelsPerPage.reduce((sum, n) => sum + n, 0) * 2;
    const totalEstimated = 2 + artworkPanels;
    return { storyPlanning: 1, characterRef: 1, artworkPanels, totalEstimated, availableBalance: credits.balance, hasSufficientCredits: credits.balance >= totalEstimated };
  }

  async getCreditHistory(): Promise<CreditTransaction[]> {
    return (await creditService.getHistory()).map(tx => ({ id: tx.id, timestamp: tx.created_at, amount: tx.amount,
      type: tx.transaction_type === 'refund' ? 'refund' : tx.amount < 0 ? 'deduction' : 'top_up', description: tx.description || tx.transaction_type }));
  }

  async refineStory(request: RefineStoryRequest): Promise<RefineStoryResponse> {
    const result = await generationApi.refine(request.story, request.inputLanguage, request.genre);
    if (result.original_story !== request.story) throw new Error('Refinement did not preserve the original input.');
    return { isMock: false, refinedStory: result.refined_story, notes: 'AI refinement: review before accepting.', proposedActs: [] };
  }

  async getProjects(filter?: { visibility?: ProjectVisibility }): Promise<ComicProject[]> {
    return comicApi.list({ visibility: filter?.visibility });
  }

  async getProjectById(id: string): Promise<ComicProject | null> {
    let project: ComicProject;
    try { project = await comicApi.get(id); }
    catch (error: any) { if (error?.status === 404) return null; throw error; }
    for (let attempt = 0; ; attempt++) {
      try {

      const characters = await contentApi.listCharacters(id);
      const pages = (await contentApi.listPages(id)).sort((a, b) => a.page_number - b.page_number);
      const hydratedPages = await Promise.all(pages.map(async (page) => {
        const panels = (await contentApi.listPanels(page.id)).sort((a, b) => a.panel_number - b.panel_number);
        const hydratedPanels = await Promise.all(panels.map(async (panel) => {
          const [panelCharacters, textElements] = await Promise.all([contentApi.listPanelCharacters(panel.id), contentApi.listText(panel.id)]);
          // Content reads cannot infer which pending panels an active job owns.
          // Job polling adds queued display only for that job's actual targets.
          const active = project.generationStatus === 'queued' || project.generationStatus === 'processing';
          const state = panel.generation_status === 'pending' ? 'pending' : panelState(panel.generation_status, active);
          return {
            id: panel.id, panelNumber: panel.panel_number, sceneDescription: panel.scene_description || '', characterIds: panelCharacters.map(character => character.id), imageUrl: panel.image_asset_id ? await generationApi.assetUrl(panel.image_asset_id) : '', generationStatus: state,
            dialogue: textElements.filter(element => element.element_type === 'speech_bubble').map(contentApi.fromText) as DialogueBubble[],
            captions: textElements.filter(element => element.element_type !== 'speech_bubble').map(contentApi.fromText) as NarrationCaption[],
          };
        }));
        return { id: page.id, pageNumber: page.page_number, panels: hydratedPanels };
      }));
      return { ...project, characters, pages: hydratedPages, coverImageUrl: hydratedPages[0]?.panels[0]?.imageUrl };
      } catch (error: any) {
        if (attempt >= 2 || (error?.status !== 404 && error?.status !== 500 && error?.status !== 503)) throw error;
        await new Promise(resolve => setTimeout(resolve, 200 * 2 ** attempt));
        project = await comicApi.get(id);
      }
    }
  }

  async persistDraftContent(projectId: string, characters: Character[], pageCount: number, panelsPerPage: number[]): Promise<void> {
    for (const character of characters) {
      const created = await contentApi.createCharacter(projectId, character);
      const reference = character.referenceImageIds.find(id => id.startsWith('data:image/png;'));
      if (reference) await generationApi.uploadReference(created.id, reference);
    }
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await contentApi.createPage(projectId, pageNumber);
      for (let panelNumber = 1; panelNumber <= panelsPerPage[pageNumber - 1]; panelNumber += 1) {
        await contentApi.createPanel(page.id, panelNumber);
      }
    }
  }

  async createProject(project: Pick<ComicProject, 'title' | 'originalStory' | 'refinedStory' | 'inputLanguage' | 'dialogueLanguage' | 'genre' | 'artStyle' | 'readingDirection' | 'pageCount' | 'panelsPerPage'>): Promise<ComicProject> {
    return comicApi.create(project);
  }

  async saveProject(project: ComicProject): Promise<ComicProject> {
    const saved = structuredClone(project);
    const isUuid = (id: string) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id);
    const currentPages = await contentApi.listPages(project.id);
    for (const page of currentPages) if (!project.pages.some(p => p.id === page.id)) await contentApi.deletePage(page.id);
    for (const page of saved.pages) {
      if (!isUuid(page.id)) page.id = (await contentApi.createPage(project.id, page.pageNumber)).id;
      else await contentApi.updatePage(page.id, page.pageNumber);
      for (const panel of page.panels) {
        if (!isUuid(panel.id)) panel.id = (await contentApi.createPanel(page.id, panel.panelNumber, panel.sceneDescription)).id;
        await contentApi.updatePanel(panel.id, panel);
        const existing = await contentApi.listText(panel.id);
        const desired = [...panel.dialogue, ...panel.captions];
        for (const text of existing) if (!desired.some(t => t.id === text.id)) await contentApi.deleteText(text.id);
        for (const [index, text] of desired.entries()) {
          text.readingOrder = index + 1;
          if (isUuid(text.id)) await contentApi.updateText(text.id, text);
          else text.id = (await contentApi.createText(panel.id, text)).id;
        }
      }
    }
    const updated = await comicApi.update(project.id, project);
    return { ...saved, ...updated, characters: saved.characters, pages: saved.pages, lastSavedAt: updated.updatedAt };
  }

  async duplicateProject(id: string): Promise<ComicProject> {
    return comicApi.duplicate(id);
  }

  async deleteProject(id: string): Promise<boolean> {
    await comicApi.delete(id);
    return true;
  }

  async setProjectVisibility(id: string, visibility: ProjectVisibility): Promise<ComicProject> {
    return comicApi.updateVisibility(id, visibility);
  }

  async startGenerationJob(project: ComicProject): Promise<GenerationJob> {
    const storageKey = `meri_generation_request_${project.id}`;
    let key = sessionStorage.getItem(storageKey);
    if (!key) { key = crypto.randomUUID(); sessionStorage.setItem(storageKey, key); }
    const result = await generationApi.start(project.id, key);
    void creditService.refresh();
    const job = await generationApi.status(result.job_id);
    // A completed/failed prior attempt is never silently replayed. A deliberate
    // later click gets a fresh key; active jobs keep the original key.
    if (job.status === 'failed' || job.status === 'completed') sessionStorage.removeItem(storageKey);
    return job;
  }

  getJobStatus(id: string) { return generationApi.status(id); }

  async retryFailedPanel(jobId: string, pageNumber: number, panelNumber: number) {
    const job = await this.getJobStatus(jobId);
    return this.withPanelRequest(job.projectId, async () => {
      const project = await this.getProjectById(job.projectId);
      const panel = project?.pages.find(p => p.pageNumber === pageNumber)?.panels.find(p => p.panelNumber === panelNumber);
      if (!panel) throw new Error('Panel not found');
      if (!['failed', 'completed'].includes(job.status) || project?.generationStatus === 'processing' || project?.generationStatus === 'queued' || panel.imageUrl || !['pending', 'failed'].includes(panel.generationStatus)) {
        throw new Error('Retry is only available for missing artwork after a failed job.');
      }
      const result = await generationApi.regenerate(panel.id);
      void creditService.refresh();
      return generationApi.status(result.job_id);
    });
  }

  async cancelGenerationJob(_id: string): Promise<boolean> {
    throw new Error('An in-flight paid request cannot be cancelled safely. You may leave this view and reopen the comic later.');
  }

  async regeneratePanel(projectId: string, pageNumber: number, panelNumber: number, promptOverride?: string, missingOnly = false) {
    return this.withPanelRequest(projectId, async () => {
      const project = await this.getProjectById(projectId);
      const panel = project?.pages.find(p => p.pageNumber === pageNumber)?.panels.find(p => p.panelNumber === panelNumber);
      if (!project || !panel) throw new Error('Panel not found');
      // A stale recovery button (another tab, or a lost response) must not
      // replace artwork which has already finished. Reopen it without a POST.
      if (missingOnly && (panel.imageUrl || panel.generationStatus === 'completed')) {
        if (!panel.imageUrl) throw new PanelRegenerationError('Saved artwork could not be displayed. Reload the saved panel; no generation was submitted.', panel);
        return { panel, project, creditsCharged: 0, remainingCredits: null };
      }
      let jobId: string | undefined;
      const readPanel = async () => {
        const updated = await this.getProjectById(projectId);
        return updated?.pages.flatMap(p => p.panels).find(p => p.id === panel.id);
      };
      try {
        const { job_id } = await generationApi.regenerate(panel.id, promptOverride);
        jobId = job_id;
        void creditService.refresh();
        for (let i = 0; i < 240; i++) {
          const job = await generationApi.status(job_id);
          if (job.status === 'failed') {
            const persisted = await readPanel().catch(() => undefined);
            throw new PanelRegenerationError(
              `${job.error || 'Panel regeneration did not finalize successfully.'} ${persisted ? 'The latest saved panel has been reloaded; the job is still reported failed.' : 'Reload the saved panel to check persisted artwork.'} Do not submit another regeneration to recover a display.`, persisted, job_id);
          }
          if (job.status === 'completed') {
            const updated = await this.getProjectById(projectId);
            const replacement = updated?.pages.flatMap(p => p.panels).find(p => p.id === panel.id);
            if (!updated || !replacement || replacement.generationStatus !== 'completed' || !replacement.imageUrl) throw new Error('Generation completed, but replacement artwork could not be loaded.');
            // A balance read failure must not turn successful artwork into failure.
            const account = await creditService.refresh();
            return { panel: replacement, project: updated, creditsCharged: 2, remainingCredits: account?.balance ?? null };
          }
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
        throw new Error('Regeneration is still running. Reload saved artwork/status; do not submit again.');
      } catch (error) {
        if (error instanceof PanelRegenerationError) throw error;
        const persisted = await readPanel().catch(() => undefined);
        throw new PanelRegenerationError(`${error instanceof Error ? error.message : 'Regeneration status could not be verified.'} Reload saved artwork/status before considering another paid request.`, persisted, jobId);
      } finally {
        void creditService.refresh();
      }
    });
  }

  async uploadReferenceImage(file: File): Promise<{ imageId: string; previewUrl: string }> {
    // Validate file type & size (max 4MB, images only)
    if (file.type !== 'image/png') {
      throw new Error('Invalid file format. Please use a PNG reference image.');
    }
    if (file.size > 4 * 1024 * 1024) {
      throw new Error('Image too large. Maximum size is 4MB.');
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const imageId = `img_ref_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
        resolve({
          imageId,
          previewUrl: reader.result as string,
        });
      };
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });
  }
}

export const comicService = new ComicServiceImpl();
