/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Meri Comic — Type Definitions
 */

export type UserRole = 'author' | 'creator';

export interface User {
  id: string;
  displayName: string;
  email: string;
  availableCredits: number | null;
  creditStatus?: 'loading' | 'ready' | 'unavailable';
  avatarUrl?: string;
  interfaceLanguage?: 'en' | 'ur';
}

export type InputLanguage = 'english' | 'roman_urdu' | 'urdu_script';
export type DialogueLanguage = 'english' | 'roman_urdu' | 'urdu_script';

export type Genre =
  | 'Horror'
  | 'Fantasy'
  | 'Adventure'
  | 'Comedy'
  | 'Drama'
  | 'Educational'
  | 'Science fiction';

export type ArtStyle =
  | 'Western comic'
  | 'Anime/manga'
  | 'Cartoon'
  | 'Watercolor'
  | 'Semi-realistic';

export type ReadingDirection = 'ltr' | 'rtl';

export type ProjectVisibility = 'private' | 'public';

export type GenerationStatus =
  | 'draft'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed';

export type CharacterRole = 'protagonist' | 'antagonist' | 'supporting';

export interface Character {
  id: string;
  name: string;
  role: CharacterRole;
  appearance: string;
  hair?: string;
  eyes?: string;
  clothing?: string;
  distinctiveFeatures?: string;
  personality?: string;
  abilities?: string;
  referenceImageIds: string[]; // references stored image IDs or local blob URIs
}

export interface DialogueBubble {
  positionConfig?: Record<string, unknown>;
  readingOrder?: number;
  id: string;
  characterId?: string;
  speakerName: string;
  text: string;
  type: 'speech' | 'thought' | 'whisper' | 'shout';
  // Position as percentage on panel canvas (0-100)
  x: number;
  y: number;
  tailDirection?: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';
}

export interface NarrationCaption {
  positionConfig?: Record<string, unknown>;
  readingOrder?: number;
  elementType?: 'narration' | 'caption';
  id: string;
  text: string;
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
}

export interface ComicPanel {
  id: string;
  panelNumber: number;
  sceneDescription: string;
  characterIds: string[];
  imageUrl: string; // SVG or rendered image
  dialogue: DialogueBubble[];
  captions: NarrationCaption[];
  generationStatus: 'pending' | 'queued' | 'processing' | 'completed' | 'failed';
  errorMessage?: string;
  aspectRatio?: 'landscape' | 'square' | 'portrait' | 'wide';
}

export interface ComicPage {
  id: string;
  pageNumber: number;
  panels: ComicPanel[];
  layoutPattern?: string; // grid identifier
}

export interface ComicProject {
  id: string;
  ownerId: string;
  ownerName?: string;
  title: string;
  coverImageUrl?: string;
  originalStory: string;
  refinedStory: string;
  inputLanguage: InputLanguage;
  dialogueLanguage: DialogueLanguage;
  genre: Genre;
  artStyle: ArtStyle;
  readingDirection: ReadingDirection;
  pageCount: number; // 1 - 5
  panelsPerPage: number[]; // array of panel counts per page (2 - 6)
  characters: Character[];
  pages: ComicPage[];
  visibility: ProjectVisibility;
  generationStatus: GenerationStatus;
  estimatedCredits: number;
  actualCredits?: number;
  createdAt: string; // ISO date
  updatedAt: string; // ISO date
  lastSavedAt?: string;
}

export type GenerationStageId =
  | 'story_plan'
  | 'storyboard'
  | 'characters'
  | 'artwork'
  | 'assembling'
  | 'saving';

export interface GenerationStage {
  id: GenerationStageId;
  label: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
}

export interface GenerationJob {
  jobType?: 'full_comic' | 'panel_regeneration';
  targetPanelId?: string;
  jobId: string;
  projectId: string;
  currentStage: GenerationStageId;
  stages: GenerationStage[];
  status: 'queued' | 'processing' | 'completed' | 'failed';
  error?: string;
  progressPageNumber?: number;
  progressPanelNumber?: number;
  totalPanels: number;
  completedPanels: number;
  panelStatuses?: Array<{ id: string; pageNumber: number; panelNumber: number; status: ComicPanel['generationStatus'] }>;
  failedPanels?: number;
  progress?: number;
  startedAt: string;
  completedAt?: string;
}

export interface CreditBreakdown {
  storyPlanning: number;
  characterRef: number;
  artworkPanels: number;
  totalEstimated: number;
  availableBalance: number;
  hasSufficientCredits: boolean;
}

export interface CreditTransaction {
  id: string;
  timestamp: string;
  amount: number;
  type: 'deduction' | 'refund' | 'top_up';
  description: string;
  projectId?: string;
  projectTitle?: string;
}
