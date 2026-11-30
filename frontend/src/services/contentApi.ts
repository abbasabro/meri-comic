import { apiRequest } from './apiClient';
import { Character, CharacterRole, ComicPage, ComicPanel, DialogueBubble, NarrationCaption } from '../types/comic';

export interface CharacterRecord {
  id: string; comic_id: string; name: string; role: CharacterRole; appearance: string | null; hair: string | null; eyes: string | null;
  clothing: string | null; distinctive_features: string | null; personality: string | null; abilities: string | null;
  created_at: string; updated_at: string; referenceImageIds?: string[];
}
export interface PageRecord { id: string; comic_id: string; page_number: number; created_at: string; updated_at: string; }
export interface PanelRecord { id: string; page_id: string; panel_number: number; scene_description: string | null; image_asset_id: string | null; generation_status: ComicPanel['generationStatus'] | 'pending'; layout_config: Record<string, unknown>; created_at: string; updated_at: string; }
export interface TextElementRecord { id: string; panel_id: string; element_type: 'speech_bubble' | 'narration' | 'caption'; character_id: string | null; content: string; reading_order: number; position_config: Record<string, unknown>; style_config: Record<string, unknown>; created_at: string; updated_at: string; }

const characterPayload = (character: Character) => ({
  name: character.name, role: character.role, appearance: character.appearance || null, hair: character.hair || null,
  eyes: character.eyes || null, clothing: character.clothing || null, distinctive_features: character.distinctiveFeatures || null,
  personality: character.personality || null, abilities: character.abilities || null,
});

const toCharacter = (record: CharacterRecord): Character => ({
  id: record.id, name: record.name, role: record.role as CharacterRole, appearance: record.appearance || '', hair: record.hair || '',
  eyes: record.eyes || '', clothing: record.clothing || '', distinctiveFeatures: record.distinctive_features || '',
  personality: record.personality || '', abilities: record.abilities || '', referenceImageIds: record.referenceImageIds || [],
});

const toTextPayload = (text: DialogueBubble | NarrationCaption) => {
  if ('speakerName' in text) {
    return {
      element_type: 'speech_bubble' as const, character_id: text.characterId || null, content: text.text,
      reading_order: text.readingOrder || 1, position_config: { ...text.positionConfig, x: text.x, y: text.y, tailDirection: text.tailDirection },
      style_config: { subtype: text.type, speakerName: text.speakerName },
    };
  }
  return { element_type: text.elementType || 'caption' as const, character_id: null, content: text.text, reading_order: text.readingOrder || 1, position_config: { ...text.positionConfig, position: text.position }, style_config: {} };
};

const fromText = (record: TextElementRecord): DialogueBubble | NarrationCaption => {
  if (record.element_type === 'speech_bubble') {
    const position = record.position_config || {};
    const style = record.style_config || {};
    return { id: record.id, positionConfig: { ...record.position_config }, characterId: record.character_id || undefined, speakerName: String(style.speakerName || 'Character'), text: record.content, readingOrder: record.reading_order, type: (style.subtype as DialogueBubble['type']) || 'speech', x: Number(position.x ?? 50), y: Number(position.y ?? 50), tailDirection: position.tailDirection as DialogueBubble['tailDirection'] };
  }
  return { id: record.id, positionConfig: { ...record.position_config }, text: record.content, elementType: record.element_type, readingOrder: record.reading_order, position: (record.position_config?.position as NarrationCaption['position']) || 'top-left' };
};

export const contentApi = {
  listCharacters: async (comicId: string) => (await apiRequest<CharacterRecord[]>(`/api/v1/comics/${comicId}/characters`)).map(toCharacter),
  createCharacter: async (comicId: string, character: Character) => toCharacter(await apiRequest<CharacterRecord>(`/api/v1/comics/${comicId}/characters`, { method: 'POST', body: JSON.stringify(characterPayload(character)) })),
  updateCharacter: async (characterId: string, character: Character) => toCharacter(await apiRequest<CharacterRecord>(`/api/v1/characters/${characterId}`, { method: 'PATCH', body: JSON.stringify(characterPayload(character)) })),
  deleteCharacter: async (characterId: string) => { await apiRequest<void>(`/api/v1/characters/${characterId}`, { method: 'DELETE' }); },
  listPages: (comicId: string) => apiRequest<PageRecord[]>(`/api/v1/comics/${comicId}/pages`),
  createPage: (comicId: string, pageNumber: number) => apiRequest<PageRecord>(`/api/v1/comics/${comicId}/pages`, { method: 'POST', body: JSON.stringify({ page_number: pageNumber }) }),
  updatePage: (pageId: string, pageNumber: number) => apiRequest<PageRecord>(`/api/v1/pages/${pageId}`, { method: 'PATCH', body: JSON.stringify({ page_number: pageNumber }) }),
  deletePage: async (pageId: string) => { await apiRequest<void>(`/api/v1/pages/${pageId}`, { method: 'DELETE' }); },
  listPanels: (pageId: string) => apiRequest<PanelRecord[]>(`/api/v1/pages/${pageId}/panels`),
  listPanelCharacters: (panelId: string) => apiRequest<CharacterRecord[]>(`/api/v1/panels/${panelId}/characters`),
  createPanel: (pageId: string, panelNumber: number, sceneDescription = '') => apiRequest<PanelRecord>(`/api/v1/pages/${pageId}/panels`, { method: 'POST', body: JSON.stringify({ panel_number: panelNumber, scene_description: sceneDescription, layout_config: {} }) }),
  updatePanel: (panelId: string, panel: ComicPanel) => apiRequest<PanelRecord>(`/api/v1/panels/${panelId}`, { method: 'PATCH', body: JSON.stringify({ scene_description: panel.sceneDescription }) }),
  deletePanel: async (panelId: string) => { await apiRequest<void>(`/api/v1/panels/${panelId}`, { method: 'DELETE' }); },
  listText: (panelId: string) => apiRequest<TextElementRecord[]>(`/api/v1/panels/${panelId}/text-elements`),
  createText: (panelId: string, text: DialogueBubble | NarrationCaption) => apiRequest<TextElementRecord>(`/api/v1/panels/${panelId}/text-elements`, { method: 'POST', body: JSON.stringify(toTextPayload(text)) }),
  updateText: (elementId: string, text: DialogueBubble | NarrationCaption) => apiRequest<TextElementRecord>(`/api/v1/panel-text-elements/${elementId}`, { method: 'PATCH', body: JSON.stringify(toTextPayload(text)) }),
  deleteText: async (elementId: string) => { await apiRequest<void>(`/api/v1/panel-text-elements/${elementId}`, { method: 'DELETE' }); },
  toCharacter,
  fromText,
};
