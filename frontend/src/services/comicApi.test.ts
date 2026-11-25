import { describe, expect, it, vi } from 'vitest';
import { comicApi, fromComicRecord, toComicPayload } from './comicApi';
import { apiRequest } from './apiClient';

vi.mock('./apiClient', () => ({
  apiRequest: vi.fn(),
}));

const apiRequestMock = vi.mocked(apiRequest);

const project = {
  title: 'A New Comic', originalStory: 'A story', refinedStory: '', inputLanguage: 'english' as const,
  dialogueLanguage: 'urdu_script' as const, genre: 'Science fiction' as const, artStyle: 'Western comic' as const,
  readingDirection: 'rtl' as const, pageCount: 2, panelsPerPage: [2, 4],
};

const record = {
  id: 'comic-1', owner_id: 'user-1', title: 'A New Comic', original_story: 'A story', refined_story: null,
  input_language: 'english' as const, dialogue_language: 'urdu_script' as const, genre: 'science_fiction',
  art_style: 'western_comic', reading_direction: 'rtl' as const, page_count: 2, panels_per_page: [2, 4],
  visibility: 'private' as const, status: 'draft' as const, estimated_credits: null, actual_credits: 0,
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', published_at: null,
};

describe('comicApi', () => {
  it('maps every supported genre to its canonical database enum', () => {
    const expected = {
      Horror: 'horror', Fantasy: 'fantasy', Adventure: 'adventure', Comedy: 'comedy', Drama: 'drama', Educational: 'educational', 'Science fiction': 'science_fiction',
    };
    for (const [label, value] of Object.entries(expected)) {
      expect(toComicPayload({ ...project, genre: label as typeof project.genre }).genre).toBe(value);
    }
  });

  it('maps every supported art style to its canonical database enum', () => {
    const expected = {
      'Western comic': 'western_comic', 'Anime/manga': 'anime_manga', Cartoon: 'cartoon', Watercolor: 'watercolor', 'Semi-realistic': 'semi_realistic',
    };
    for (const [label, value] of Object.entries(expected)) {
      expect(toComicPayload({ ...project, artStyle: label as typeof project.artStyle }).art_style).toBe(value);
    }
  });

  it('maps human-readable wizard values to database enums', () => {
    expect(toComicPayload(project)).toEqual({
      title: 'A New Comic', original_story: 'A story', refined_story: null, input_language: 'english',
      dialogue_language: 'urdu_script', genre: 'science_fiction', art_style: 'western_comic',
      reading_direction: 'rtl', page_count: 2, panels_per_page: [2, 4],
    });
  });

  it('maps database records back to the existing project model', () => {
    expect(fromComicRecord(record)).toMatchObject({ id: 'comic-1', genre: 'Science fiction', artStyle: 'Western comic', pages: [] });
  });

  it('sends create, list, update and delete requests through the shared API client', async () => {
    apiRequestMock
      .mockResolvedValueOnce(record)
      .mockResolvedValueOnce({ items: [record] })
      .mockResolvedValueOnce(record)
      .mockResolvedValueOnce(undefined);

    await comicApi.create(project);
    await comicApi.list({ page: 2, pageSize: 5, visibility: 'private' });
    await comicApi.update('comic-1', project);
    await comicApi.delete('comic-1');

    expect(apiRequestMock.mock.calls[0]).toEqual(['/api/v1/comics', expect.objectContaining({ method: 'POST', body: expect.stringContaining('science_fiction') })]);
    expect(apiRequestMock.mock.calls[1][0]).toContain('/api/v1/comics?page=2&page_size=5&visibility=private');
    expect(apiRequestMock.mock.calls[2]).toEqual(['/api/v1/comics/comic-1', expect.objectContaining({ method: 'PATCH' })]);
    expect(apiRequestMock.mock.calls[3]).toEqual(['/api/v1/comics/comic-1', { method: 'DELETE' }]);
  });

  it('sends canonical enum values when creating from wizard labels', async () => {
    apiRequestMock.mockResolvedValueOnce(record);
    await comicApi.create({ ...project, genre: 'Horror', artStyle: 'Anime/manga' });
    const body = JSON.parse(String(apiRequestMock.mock.calls[0][1]?.body));
    expect(body.genre).toBe('horror');
    expect(body.art_style).toBe('anime_manga');
    expect(body.page_count).toBe(2);
    expect(body.panels_per_page).toEqual([2, 4]);
  });

  it('uses the visibility endpoint and public explore endpoint', async () => {
    apiRequestMock.mockResolvedValueOnce({ ...record, status: 'completed', visibility: 'public' }).mockResolvedValueOnce({ items: [record] });
    await comicApi.updateVisibility('comic-1', 'public');
    await comicApi.explore({ search: 'A New', genre: 'fantasy' });
    expect(apiRequestMock.mock.calls[0]).toEqual(['/api/v1/comics/comic-1/visibility', expect.objectContaining({ method: 'PATCH', body: '{"visibility":"public"}' })]);
    expect(apiRequestMock.mock.calls[1][0]).toContain('/api/v1/explore/comics?');
    expect(apiRequestMock.mock.calls[1][0]).toContain('search=A+New');
    expect(apiRequestMock.mock.calls[1][0]).toContain('genre=fantasy');
  });

  it('duplicates through the backend and uses the returned UUID', async () => {
    apiRequestMock.mockResolvedValueOnce({ ...record, id: 'comic-copy', title: 'A New Comic (Copy)' });
    const duplicate = await comicApi.duplicate('comic-1');
    expect(duplicate.id).toBe('comic-copy');
    expect(apiRequestMock).toHaveBeenCalledWith('/api/v1/comics/comic-1/duplicate', { method: 'POST' });
  });
});
