import { apiRequest } from './apiClient';
import { ComicProject, ArtStyle, Genre, InputLanguage, DialogueLanguage, ReadingDirection, ProjectVisibility, GenerationStatus } from '../types/comic';

export interface ComicApiRecord {
  id: string;
  owner_id: string;
  title: string;
  original_story: string;
  refined_story: string | null;
  input_language: InputLanguage;
  dialogue_language: DialogueLanguage;
  genre: string;
  art_style: string;
  reading_direction: ReadingDirection;
  page_count: number;
  panels_per_page: number[];
  visibility: ProjectVisibility;
  status: GenerationStatus;
  estimated_credits: number | null;
  actual_credits: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface ComicDraftPayload {
  title: string;
  original_story: string;
  refined_story?: string | null;
  input_language: InputLanguage;
  dialogue_language: DialogueLanguage;
  genre: string;
  art_style: string;
  reading_direction: ReadingDirection;
  page_count: number;
  panels_per_page: number[];
}

interface PublicComicRecord extends ComicApiRecord {
  characters: any[];
  pages: Array<{ id: string; page_number: number; panels: Array<any> }>;
}

export type ComicProjectFields = Pick<ComicProject, 'title' | 'originalStory' | 'refinedStory' | 'inputLanguage' | 'dialogueLanguage' | 'genre' | 'artStyle' | 'readingDirection' | 'pageCount' | 'panelsPerPage'>;

const genreToDb: Record<Genre, string> = {
  Horror: 'horror', Fantasy: 'fantasy', Adventure: 'adventure', Comedy: 'comedy', Drama: 'drama', Educational: 'educational', 'Science fiction': 'science_fiction',
};
const genreFromDb: Record<string, Genre> = Object.fromEntries(Object.entries(genreToDb).map(([label, value]) => [value, label])) as Record<string, Genre>;
const artStyleToDb: Record<ArtStyle, string> = {
  'Western comic': 'western_comic', 'Anime/manga': 'anime_manga', Cartoon: 'cartoon', Watercolor: 'watercolor', 'Semi-realistic': 'semi_realistic',
};
const artStyleFromDb: Record<string, ArtStyle> = Object.fromEntries(Object.entries(artStyleToDb).map(([label, value]) => [value, label])) as Record<string, ArtStyle>;

export function toComicPayload(project: ComicProjectFields): ComicDraftPayload {
  return {
    title: project.title,
    original_story: project.originalStory,
    refined_story: project.refinedStory || null,
    input_language: project.inputLanguage,
    dialogue_language: project.dialogueLanguage,
    genre: genreToDb[project.genre],
    art_style: artStyleToDb[project.artStyle],
    reading_direction: project.readingDirection,
    page_count: project.pageCount,
    panels_per_page: project.panelsPerPage,
  };
}

export function fromComicRecord(record: ComicApiRecord): ComicProject {
  return {
    id: record.id,
    ownerId: record.owner_id,
    title: record.title,
    originalStory: record.original_story,
    refinedStory: record.refined_story || '',
    inputLanguage: record.input_language,
    dialogueLanguage: record.dialogue_language,
    genre: genreFromDb[record.genre] || 'Fantasy',
    artStyle: artStyleFromDb[record.art_style] || 'Western comic',
    readingDirection: record.reading_direction,
    pageCount: record.page_count,
    panelsPerPage: record.panels_per_page,
    visibility: record.visibility,
    generationStatus: record.status,
    estimatedCredits: record.estimated_credits || 0,
    actualCredits: record.actual_credits,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
    characters: [],
    pages: [],
  };
}

function fromPublicRecord(record: PublicComicRecord): ComicProject {
  const project = fromComicRecord(record);
  return {
    ...project,
    characters: (record.characters || []).map((character) => ({
      id: character.id, name: character.name, role: character.role, appearance: character.appearance || '',
      hair: character.hair || '', eyes: character.eyes || '', clothing: character.clothing || '',
      distinctiveFeatures: character.distinctive_features || '', personality: character.personality || '',
      abilities: character.abilities || '', referenceImageIds: [],
    })),
    pages: (record.pages || []).map((page) => ({
      id: page.id,
      pageNumber: page.page_number,
      panels: (page.panels || []).map((panel) => ({
        id: panel.id, panelNumber: panel.panel_number, sceneDescription: panel.scene_description || '',
        characterIds: (panel.characters || []).map((character: any) => character.id), imageUrl: '',
        generationStatus: panel.generation_status, dialogue: (panel.text_elements || []).filter((text: any) => text.element_type === 'speech_bubble').map((text: any) => ({ id: text.id, characterId: text.character_id || undefined, speakerName: String(text.style_config?.speakerName || 'Character'), text: text.content, type: text.style_config?.subtype || 'speech', x: Number(text.position_config?.x || 0), y: Number(text.position_config?.y || 0), tailDirection: text.position_config?.tailDirection })),
        captions: (panel.text_elements || []).filter((text: any) => text.element_type !== 'speech_bubble').map((text: any) => ({ id: text.id, text: text.content, position: text.position_config?.position || 'top-left' })),
      })),
    })),
  };
}

export const comicApi = {
  create: async (project: ComicProjectFields) => {
    const payload = toComicPayload(project);
    return fromComicRecord(await apiRequest<ComicApiRecord>('/api/v1/comics', { method: 'POST', body: JSON.stringify(payload) }));
  },
  list: async (params: { page?: number; pageSize?: number; status?: GenerationStatus; visibility?: ProjectVisibility } = {}) => {
    const query = new URLSearchParams({ page: String(params.page || 1), page_size: String(params.pageSize || 100) });
    if (params.status) query.set('status', params.status);
    if (params.visibility) query.set('visibility', params.visibility);
    const response = await apiRequest<{ items: ComicApiRecord[] }>(`/api/v1/comics?${query.toString()}`);
    return response.items.map(fromComicRecord);
  },
  get: async (id: string) => fromComicRecord(await apiRequest<ComicApiRecord>(`/api/v1/comics/${encodeURIComponent(id)}`)),
  duplicate: async (id: string) => fromComicRecord(await apiRequest<ComicApiRecord>(`/api/v1/comics/${encodeURIComponent(id)}/duplicate`, { method: 'POST' })),
  update: async (id: string, project: ComicProjectFields) => fromComicRecord(await apiRequest<ComicApiRecord>(`/api/v1/comics/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(toComicPayload(project)) })),
  updateVisibility: async (id: string, visibility: ProjectVisibility) => fromComicRecord(await apiRequest<ComicApiRecord>(`/api/v1/comics/${encodeURIComponent(id)}/visibility`, { method: 'PATCH', body: JSON.stringify({ visibility }) })),
  explore: async (params: { search?: string; genre?: string; artStyle?: string; page?: number; pageSize?: number } = {}) => {
    const query = new URLSearchParams({ page: String(params.page || 1), page_size: String(params.pageSize || 20) });
    if (params.search) query.set('search', params.search);
    if (params.genre && params.genre !== 'all') query.set('genre', params.genre);
    if (params.artStyle && params.artStyle !== 'all') query.set('art_style', params.artStyle);
    const response = await apiRequest<{ items: ComicApiRecord[] }>(`/api/v1/explore/comics?${query.toString()}`);
    return response.items.map(fromComicRecord);
  },
  getPublic: async (id: string) => fromPublicRecord(await apiRequest<PublicComicRecord>(`/api/v1/public/comics/${encodeURIComponent(id)}`)),
  delete: async (id: string) => { await apiRequest<void>(`/api/v1/comics/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
};
