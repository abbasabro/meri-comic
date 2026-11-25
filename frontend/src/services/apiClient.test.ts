import { beforeEach, describe, expect, it, vi } from 'vitest';

const getSession = vi.fn();
vi.mock('../lib/supabase', () => ({ getSupabaseClient: vi.fn(() => ({ auth: { getSession } })) }));

import { ApiError, apiRequest } from './apiClient';

describe('apiRequest', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    getSession.mockResolvedValue({ data: { session: { access_token: 'verified-session-token' } } });
  });

  it('attaches the current Supabase access token to protected requests', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_input, init) => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
    await apiRequest('/api/v1/auth/me');
    const [, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer verified-session-token');
  });

  it('surfaces structured HTTP errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Request validation failed', details: [{ loc: ['body', 'original_story'], msg: 'String should have at least 1 character', type: 'string_too_short' }] } }), { status: 422 })));
    await expect(apiRequest('/api/v1/comics/missing')).rejects.toMatchObject({ status: 422, message: expect.stringContaining('original_story: String should have at least 1 character') });
  });

  it('distinguishes network failures from backend HTTP failures', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(apiRequest('/health')).rejects.toEqual(expect.objectContaining({ status: 0 }));
    await expect(apiRequest('/health')).rejects.toBeInstanceOf(ApiError);
  });

  it('accepts empty successful responses such as DELETE 204', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })));
    await expect(apiRequest<void>('/api/v1/panels/p1', { method: 'DELETE' })).resolves.toBeUndefined();
  });
});
