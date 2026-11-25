import { describe, expect, it, vi } from 'vitest';
import { apiRequest } from './apiClient';
import { contentApi } from './contentApi';

vi.mock('./apiClient', () => ({ apiRequest: vi.fn() }));
const request = vi.mocked(apiRequest);

const character = { id: 'c1', comic_id: 'comic1', name: 'Asha', role: 'protagonist' as const, appearance: 'Tall', hair: null, eyes: null, clothing: null, distinctive_features: null, personality: null, abilities: null, created_at: '', updated_at: '' };

describe('contentApi', () => {
  it('persists character fields using database column names', async () => {
    request.mockResolvedValueOnce(character);
    const result = await contentApi.createCharacter('comic1', { id: 'local', name: 'Asha', role: 'protagonist', appearance: 'Tall', referenceImageIds: [] });
    expect(result.id).toBe('c1');
    expect(request).toHaveBeenCalledWith('/api/v1/comics/comic1/characters', expect.objectContaining({ method: 'POST', body: expect.stringContaining('distinctive_features') }));
  });

  it('maps dialogue subtypes into style metadata without discarding them', async () => {
    request.mockResolvedValueOnce({ id: 'text1', panel_id: 'p1', element_type: 'speech_bubble', character_id: null, content: 'Stop!', reading_order: 1, position_config: { x: 20, y: 30 }, style_config: { subtype: 'shout', speakerName: 'Asha' }, created_at: '', updated_at: '' });
    await contentApi.createText('p1', { id: 'local', speakerName: 'Asha', text: 'Stop!', type: 'shout', x: 20, y: 30 });
    expect(request.mock.calls[0][1]).toEqual(expect.objectContaining({ body: expect.stringContaining('"subtype":"shout"') }));
  });

  it('uses 204 responses for delete operations without parsing JSON', async () => {
    request.mockResolvedValueOnce(undefined);
    await expect(contentApi.deletePanel('p1')).resolves.toBeUndefined();
    expect(request).toHaveBeenCalledWith('/api/v1/panels/p1', { method: 'DELETE' });
  });
});
