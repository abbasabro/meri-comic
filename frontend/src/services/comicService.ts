/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Meri Comic — Service Layer Interface & Mock Implementation
 * Clearly labelled MOCK implementation satisfying Section 2 & Section 8.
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
import { SEED_COMICS, SEED_CURRENT_USER } from '../data/seedComics';
import { SeedArtworks } from '../data/panelArt';
import { comicApi } from './comicApi';
import { contentApi } from './contentApi';

const STORAGE_KEYS = {
  PROJECTS: 'meri_comic_projects_v1',
  USER: 'meri_comic_user_v1',
  TRANSACTIONS: 'meri_comic_transactions_v1',
  DEV_MODE: 'meri_comic_dev_mode_v1',
};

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
    promptOverride?: string
  ): Promise<{ panel: ComicPanel; creditsCharged: number; remainingCredits: number }>;

  // Uploads
  uploadReferenceImage(file: File): Promise<{ imageId: string; previewUrl: string }>;
}

class MockComicServiceImpl implements IComicService {
  private inMemoryJobs: Map<string, GenerationJob> = new Map();
  private isDevFastMode: boolean = false;

  constructor() {
    this.initStorage();
  }

  private initStorage() {
    if (!localStorage.getItem(STORAGE_KEYS.PROJECTS)) {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(SEED_COMICS));
    }
    if (!localStorage.getItem(STORAGE_KEYS.USER)) {
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(SEED_CURRENT_USER));
    }
    if (!localStorage.getItem(STORAGE_KEYS.TRANSACTIONS)) {
      const initialTx: CreditTransaction[] = [
        {
          id: 'tx_welcome',
          timestamp: new Date().toISOString(),
          amount: 100,
          type: 'top_up',
          description: 'Initial FYP Demonstration Grant (MOCK)',
        },
        {
          id: 'tx_seed_1',
          timestamp: new Date(Date.now() - 3600 * 1000 * 48).toISOString(),
          amount: -18,
          type: 'deduction',
          description: 'Generated "The Cursed Book" (3 pages, 9 panels)',
          projectId: 'comic_cursed_book_01',
          projectTitle: 'The Cursed Book',
        }
      ];
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(initialTx));
    }
    this.isDevFastMode = localStorage.getItem(STORAGE_KEYS.DEV_MODE) === 'true';
  }

  public setDevFastMode(enabled: boolean) {
    this.isDevFastMode = enabled;
    localStorage.setItem(STORAGE_KEYS.DEV_MODE, String(enabled));
  }

  public getDevFastMode(): boolean {
    return this.isDevFastMode;
  }

  public resetToSeedData() {
    localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(SEED_COMICS));
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(SEED_CURRENT_USER));
    window.location.reload();
  }

  async getCurrentUser(): Promise<User> {
    const raw = localStorage.getItem(STORAGE_KEYS.USER);
    return raw ? JSON.parse(raw) : SEED_CURRENT_USER;
  }

  async updateUser(updates: Partial<User>): Promise<User> {
    const user = await this.getCurrentUser();
    const updated = { ...user, ...updates };
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(updated));
    return updated;
  }

  async getCreditBreakdown(request: CostEstimateRequest): Promise<CreditBreakdown> {
    const user = await this.getCurrentUser();
    const totalPanels = request.panelsPerPage.reduce((sum, p) => sum + p, 0);
    // Backend pricing policy:
    // 1 credit for Story Planning & Scripting
    // 1 credit per character concept check (flat 1 if chars > 0)
    // 2 credits per generated artwork panel
    const storyPlanning = 1;
    const characterRef = request.characterCount > 0 ? 1 : 0;
    const artworkPanels = totalPanels * 2;
    const totalEstimated = storyPlanning + characterRef + artworkPanels;

    return {
      storyPlanning,
      characterRef,
      artworkPanels,
      totalEstimated,
      availableBalance: user.availableCredits,
      hasSufficientCredits: user.availableCredits >= totalEstimated,
    };
  }

  async getCreditHistory(): Promise<CreditTransaction[]> {
    const raw = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    return raw ? JSON.parse(raw) : [];
  }


  async refineStory(request: RefineStoryRequest): Promise<RefineStoryResponse> {
    // Labelled MOCK refinement
    await new Promise(r => setTimeout(r, 800)); // Honest network latency

    let refined = '';
    const cleanStory = request.story.trim();

    if (request.inputLanguage === 'urdu_script') {
      refined = `منظر ۱: کہانی کا آغاز پراسرار گلیوں اور گہرے سائے سے ہوتا ہے۔ مرکزی کردار ایک اہم فیصلے کے موڑ پر کھڑا ہے۔\nمنظر ۲: اچانک ایک غیر متوقع موڑ آتا ہے جس سے تناؤ عروج پر پہنچ جاتا ہے۔\nمنظر ۳: حتمی معرکہ اور سچائی کا انکشاف، جس سے آئندہ کی راہیں ہموار ہوتی ہیں۔\n\nاصل خیال:\n"${cleanStory}"`;
    } else if (request.inputLanguage === 'roman_urdu') {
      refined = `Scene 1: Kahani ka aaghaz pur-asraar fiza mein hota hai. Markazi kirdar ek ahem faislay par pohanchta hai.\nScene 2: Achanak ek naya mod aata hai aur tanao barh jaata hai.\nScene 3: Aakhri tasadum aur sachi baat ka inkishaaf.\n\nAsal Koshish:\n"${cleanStory}"`;
    } else {
      refined = `Act I (Introduction): A tense atmospheric opening setting up the immediate dilemma. The protagonist encounters the catalyst.\n\nAct II (Escalation & Confrontation): Stakes are raised through a sudden revelation; obstacles mount.\n\nAct III (Resolution/Cliffhanger): The climax peaks in high visual momentum, leading directly into the multi-panel comic climax.\n\nAdapted from:\n"${cleanStory}"`;
    }

    return {
      isMock: true,
      refinedStory: refined,
      notes: 'MOCK AI Story Refinement: Structured into narrative visual beats suitable for comic panel division.',
      proposedActs: [
        { act: 1, title: 'Atmospheric Setup', summary: 'Establishing wide panel and character entry.' },
        { act: 2, title: 'Dramatic Tension', summary: 'Close-up discovery and turning point.' },
        { act: 3, title: 'Visual Climax', summary: 'High-energy consequence or cliffhanger.' },
      ]
    };
  }

  async getProjects(filter?: { visibility?: ProjectVisibility }): Promise<ComicProject[]> {
    return comicApi.list({ visibility: filter?.visibility });
  }

  async getProjectById(id: string): Promise<ComicProject | null> {
    try {
      const project = await comicApi.get(id);
      const characters = await contentApi.listCharacters(id);
      const pages = await contentApi.listPages(id);
      const hydratedPages = await Promise.all(pages.map(async (page) => {
        const panels = await contentApi.listPanels(page.id);
        const hydratedPanels = await Promise.all(panels.map(async (panel) => {
          const [panelCharacters, textElements] = await Promise.all([contentApi.listPanelCharacters(panel.id), contentApi.listText(panel.id)]);
          return {
            id: panel.id, panelNumber: panel.panel_number, sceneDescription: panel.scene_description || '', characterIds: panelCharacters.map(character => character.id), imageUrl: '', generationStatus: panel.generation_status,
            dialogue: textElements.filter(element => element.element_type === 'speech_bubble').map(contentApi.fromText) as DialogueBubble[],
            captions: textElements.filter(element => element.element_type !== 'speech_bubble').map(contentApi.fromText) as NarrationCaption[],
          };
        }));
        return { id: page.id, pageNumber: page.page_number, panels: hydratedPanels };
      }));
      return { ...project, characters, pages: hydratedPages };
    } catch (error: any) {
      if (error?.status === 404) return null;
      throw error;
    }
  }

  async persistDraftContent(projectId: string, characters: Character[], pageCount: number, panelsPerPage: number[]): Promise<void> {
    const createdCharacters = await Promise.all(characters.map(character => contentApi.createCharacter(projectId, character)));
    void createdCharacters;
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
    const updated = await comicApi.update(project.id, project);
    return { ...project, ...updated, characters: project.characters, pages: project.pages, lastSavedAt: updated.updatedAt };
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
    const estimate = await this.getCreditBreakdown({
      pageCount: project.pageCount,
      panelsPerPage: project.panelsPerPage,
      characterCount: project.characters.length,
    });

    const user = await this.getCurrentUser();
    if (user.availableCredits < estimate.totalEstimated) {
      throw new Error(`Insufficient credits. Required: ${estimate.totalEstimated}, Available: ${user.availableCredits}`);
    }

    // Deduct credits
    user.availableCredits -= estimate.totalEstimated;
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));

    const txs = await this.getCreditHistory();
    const newTx: CreditTransaction = {
      id: `tx_${Date.now()}`,
      timestamp: new Date().toISOString(),
      amount: -estimate.totalEstimated,
      type: 'deduction',
      description: `Comic Generation: "${project.title}" (${project.pageCount} pages, ${estimate.artworkPanels / 2} panels)`,
      projectId: project.id,
      projectTitle: project.title,
    };
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify([newTx, ...txs]));

    const totalPanels = project.panelsPerPage.reduce((sum, p) => sum + p, 0);

    const stages: GenerationJob['stages'] = [
      { id: 'story_plan', label: 'Preparing story plan', description: 'Deconstructing narrative beats into visual actions', status: 'in_progress' },
      { id: 'storyboard', label: 'Creating panel-by-panel storyboard', description: 'Computing aspect ratios, camera angles, and speech layout', status: 'pending' },
      { id: 'characters', label: 'Preparing character references', description: 'Locking facial consistency and wardrobe tokens', status: 'pending' },
      { id: 'artwork', label: 'Generating artwork', description: 'Rendering line art, ink textures and crosshatching', status: 'pending' },
      { id: 'assembling', label: 'Assembling pages', description: 'Binding panels into printable grid plates', status: 'pending' },
      { id: 'saving', label: 'Saving the comic', description: 'Writing panels and editable dialogue layers to database', status: 'pending' },
    ];

    const jobId = `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const job: GenerationJob = {
      jobId,
      projectId: project.id,
      currentStage: 'story_plan',
      stages,
      status: 'processing',
      progressPageNumber: 1,
      progressPanelNumber: 0,
      totalPanels,
      completedPanels: 0,
      startedAt: new Date().toISOString(),
    };

    this.inMemoryJobs.set(jobId, job);

    // Save project with initial processing state and skeleton pages
    project.generationStatus = 'processing';
    project.estimatedCredits = estimate.totalEstimated;
    project.actualCredits = estimate.totalEstimated;

    // Build the initial pages structure if empty or mismatched
    const generatedPages: ComicPage[] = [];
    for (let pIndex = 0; pIndex < project.pageCount; pIndex++) {
      const pageNum = pIndex + 1;
      const count = project.panelsPerPage[pIndex] || 2;
      const panels: ComicPanel[] = [];
      for (let panIndex = 0; panIndex < count; panIndex++) {
        const panNum = panIndex + 1;
        panels.push({
          id: `panel_${project.id}_${pageNum}_${panNum}`,
          panelNumber: panNum,
          sceneDescription: `Scene for page ${pageNum}, panel ${panNum}: ${project.title} - ${project.characters[0]?.name || 'Character'} in action.`,
          characterIds: project.characters.map(c => c.id).slice(0, 2),
          imageUrl: '',
          dialogue: [
            {
              id: `dial_${pageNum}_${panNum}_1`,
              speakerName: project.characters[0]?.name || 'Narrator',
              text: project.dialogueLanguage === 'urdu_script' ? 'کہانی کا نیا موڑ!' : (project.dialogueLanguage === 'roman_urdu' ? 'Hum aage barh rahe hain!' : 'Moving forward through the fog!'),
              type: 'speech',
              x: 25,
              y: 20,
              tailDirection: 'bottom-left',
            }
          ],
          captions: panNum === 1 ? [
            {
              id: `cap_${pageNum}_${panNum}_1`,
              text: `Page ${pageNum} • ${project.genre.toUpperCase()}`,
              position: 'top-left'
            }
          ] : [],
          generationStatus: 'queued',
        });
      }
      generatedPages.push({
        id: `page_${project.id}_${pageNum}`,
        pageNumber: pageNum,
        panels,
      });
    }

    project.pages = generatedPages;
    await this.saveProject(project);

    return job;
  }

  async getJobStatus(jobId: string): Promise<GenerationJob> {
    const job = this.inMemoryJobs.get(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }

    // Step simulation progression
    if (job.status === 'processing') {
      const stageIdx = job.stages.findIndex(s => s.id === job.currentStage);
      
      // Advance stages
      if (job.currentStage === 'story_plan') {
        job.stages[0].status = 'completed';
        job.stages[1].status = 'in_progress';
        job.currentStage = 'storyboard';
      } else if (job.currentStage === 'storyboard') {
        job.stages[1].status = 'completed';
        job.stages[2].status = 'in_progress';
        job.currentStage = 'characters';
      } else if (job.currentStage === 'characters') {
        job.stages[2].status = 'completed';
        job.stages[3].status = 'in_progress';
        job.currentStage = 'artwork';
        job.completedPanels = 1;
        await this.revealNextPanel(job.projectId, 1);
      } else if (job.currentStage === 'artwork') {
        if (job.completedPanels < job.totalPanels) {
          job.completedPanels += 1;
          await this.revealNextPanel(job.projectId, job.completedPanels);
        } else {
          job.stages[3].status = 'completed';
          job.stages[4].status = 'in_progress';
          job.currentStage = 'assembling';
        }
      } else if (job.currentStage === 'assembling') {
        job.stages[4].status = 'completed';
        job.stages[5].status = 'in_progress';
        job.currentStage = 'saving';
      } else if (job.currentStage === 'saving') {
        job.stages[5].status = 'completed';
        job.status = 'completed';
        job.completedAt = new Date().toISOString();

        // Mark project as completed
        const project = await this.getProjectById(job.projectId);
        if (project) {
          project.generationStatus = 'completed';
          if (!project.coverImageUrl && project.pages[0]?.panels[0]?.imageUrl) {
            project.coverImageUrl = project.pages[0].panels[0].imageUrl;
          }
          await this.saveProject(project);
        }
      }
    }

    return { ...job };
  }

  private async revealNextPanel(projectId: string, completedCount: number) {
    const project = await this.getProjectById(projectId);
    if (!project) return;

    let panelCounter = 0;
    for (const page of project.pages) {
      for (const panel of page.panels) {
        panelCounter++;
        if (panelCounter <= completedCount) {
          if (!panel.imageUrl || panel.generationStatus !== 'completed') {
            panel.imageUrl = SeedArtworks.createCustomPanelArt(panel.sceneDescription, panel.panelNumber, project.artStyle);
            panel.generationStatus = 'completed';
          }
        }
      }
    }
    await this.saveProject(project);
  }

  async retryFailedPanel(jobId: string, pageNumber: number, panelNumber: number): Promise<GenerationJob> {
    const job = this.inMemoryJobs.get(jobId);
    if (!job) throw new Error('Job not found');
    const project = await this.getProjectById(job.projectId);
    if (project) {
      const page = project.pages.find(p => p.pageNumber === pageNumber);
      const panel = page?.panels.find(p => p.panelNumber === panelNumber);
      if (panel) {
        panel.generationStatus = 'completed';
        panel.imageUrl = SeedArtworks.createCustomPanelArt(panel.sceneDescription, panel.panelNumber, project.artStyle);
        await this.saveProject(project);
      }
    }
    return job;
  }

  async cancelGenerationJob(jobId: string): Promise<boolean> {
    const job = this.inMemoryJobs.get(jobId);
    if (job) {
      job.status = 'failed';
      job.error = 'Job cancelled by author.';
      return true;
    }
    return false;
  }

  async regeneratePanel(
    projectId: string,
    pageNumber: number,
    panelNumber: number,
    promptOverride?: string
  ): Promise<{ panel: ComicPanel; creditsCharged: number; remainingCredits: number }> {
    const user = await this.getCurrentUser();
    const COST = 2; // 2 credits per single panel regeneration
    if (user.availableCredits < COST) {
      throw new Error(`Insufficient credits. Required: ${COST}, Available: ${user.availableCredits}`);
    }

    const project = await this.getProjectById(projectId);
    if (!project) throw new Error('Project not found');

    const page = project.pages.find(p => p.pageNumber === pageNumber);
    if (!page) throw new Error(`Page ${pageNumber} not found`);

    const panel = page.panels.find(p => p.panelNumber === panelNumber);
    if (!panel) throw new Error(`Panel ${panelNumber} not found`);

    // Deduct
    user.availableCredits -= COST;
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));

    const txs = await this.getCreditHistory();
    const newTx: CreditTransaction = {
      id: `tx_${Date.now()}`,
      timestamp: new Date().toISOString(),
      amount: -COST,
      type: 'deduction',
      description: `Regenerated Page ${pageNumber}, Panel ${panelNumber} on "${project.title}"`,
      projectId: project.id,
      projectTitle: project.title,
    };
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify([newTx, ...txs]));

    // Update panel
    if (promptOverride) {
      panel.sceneDescription = promptOverride;
    }
    panel.imageUrl = SeedArtworks.createCustomPanelArt(
      promptOverride || panel.sceneDescription,
      panel.panelNumber,
      project.artStyle
    );
    panel.generationStatus = 'completed';

    await this.saveProject(project);

    return {
      panel,
      creditsCharged: COST,
      remainingCredits: user.availableCredits,
    };
  }

  async uploadReferenceImage(file: File): Promise<{ imageId: string; previewUrl: string }> {
    // Validate file type & size (max 4MB, images only)
    if (!file.type.startsWith('image/')) {
      throw new Error('Invalid file format. Please upload PNG, JPEG or WEBP.');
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

export const comicService = new MockComicServiceImpl();
