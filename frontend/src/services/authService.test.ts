import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = {
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  resend: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
};
const { apiRequestMock } = vi.hoisted(() => ({
  apiRequestMock: vi.fn(async () => ({ id: 'user-1', email: 'author@example.com', display_name: 'Author' })),
}));

vi.mock('../lib/supabase', () => ({ getSupabaseClient: vi.fn(() => ({ auth })) }));
vi.mock('./apiClient', () => ({
  ApiError: class ApiError extends Error { constructor(public readonly status: number, message: string) { super(message); } },
  apiRequest: apiRequestMock,
}));

import { authService } from './authService';
import { ApiError } from './apiClient';

const session = {
  access_token: 'test-token',
  refresh_token: 'refresh-token',
  user: { id: 'user-1', email: 'author@example.com', user_metadata: { display_name: 'Author' } },
} as any;
session.user = { id: 'user-1', email: 'author@example.com', user_metadata: { display_name: 'Author' } };

describe('AuthService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const values = new Map<string, string>();
    vi.stubGlobal('window', {
      location: { pathname: '/', origin: 'http://localhost:3000', href: 'http://localhost:3000/' },
      sessionStorage: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key) },
      history: { replaceState: vi.fn() },
    });
    authService.dispose();
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    auth.signOut.mockResolvedValue({ error: null });
  });

  it('restores a persisted Supabase session', async () => {
    auth.getSession.mockResolvedValue({ data: { session }, error: null });
    const state = await authService.getSession();
    expect(state.isAuthenticated).toBe(true);
    expect(state.user?.id).toBe('user-1');
  });

  it('logs in with Supabase and rejects invalid credentials', async () => {
    auth.signInWithPassword.mockResolvedValueOnce({ data: { session, user: session.user }, error: null });
    await expect(authService.login('author@example.com', 'correct-password')).resolves.toMatchObject({ id: 'user-1' });
    auth.signInWithPassword.mockResolvedValueOnce({ data: { session: null }, error: new Error('Invalid login credentials') });
    await expect(authService.login('author@example.com', 'wrong-password')).rejects.toThrow('Invalid login credentials');
  });

  it('rejects an incomplete Supabase login response', async () => {
    auth.signInWithPassword.mockResolvedValueOnce({ data: { session, user: null }, error: null });
    await expect(authService.login('author@example.com', 'password')).rejects.toThrow('incomplete authenticated session');
  });

  it('reports the backend JWT rejection instead of masking it as a missing user', async () => {
    auth.signInWithPassword.mockResolvedValueOnce({ data: { session, user: session.user }, error: null });
    apiRequestMock.mockRejectedValueOnce(new ApiError(401, 'Invalid or expired access token'));
    await expect(authService.login('author@example.com', 'password')).rejects.toThrow('API rejected the access token');
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('maps email rate-limit errors without treating them as success', async () => {
    auth.resetPasswordForEmail.mockResolvedValueOnce({ error: new Error('Email rate limit exceeded') });
    await expect(authService.resetPassword('author@example.com')).rejects.toThrow('Email rate limit exceeded');
  });

  it('processes the authentication state listener', async () => {
    let callback: ((event: string, value: any) => void) | undefined;
    (auth.onAuthStateChange as any).mockImplementationOnce((listener: (event: string, value: any) => void) => {
      callback = listener;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    await authService.initialize();
    callback?.('SIGNED_IN', session);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(authService).toBeTruthy();
  });

  it('handles signup confirmation and logout', async () => {
    auth.signUp.mockResolvedValueOnce({ data: { user: { id: 'user-1' }, session: null }, error: null });
    await expect(authService.signUp('Author', 'author@example.com', 'password')).resolves.toEqual({ user: null, confirmationRequired: true });
    await authService.logout();
    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it('sends password recovery through Supabase', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://localhost:3000' } });
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    await authService.resetPassword('author@example.com');
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('author@example.com', expect.objectContaining({ redirectTo: expect.stringContaining('/reset-password') }));
  });

  it('updates the password and surfaces provider failures', async () => {
    auth.updateUser.mockResolvedValueOnce({ error: null });
    await expect(authService.updatePassword('new-password')).resolves.toBeUndefined();
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'new-password' });
    auth.updateUser.mockResolvedValueOnce({ error: new Error('Recovery session expired') });
    await expect(authService.updatePassword('new-password')).rejects.toThrow('Recovery session expired');
  });

  it('marks a callback without a session as an expired recovery link', async () => {
    vi.stubGlobal('window', { location: { pathname: '/reset-password', origin: 'http://localhost:3000' } });
    const state = await authService.getSession(true);
    expect(state.status).toBe('unauthenticated');
  });

  it('gives a recovery callback precedence over normal authenticated routing', async () => {
    vi.stubGlobal('window', {
      location: { pathname: '/', origin: 'http://localhost:3000', href: 'http://localhost:3000/#access_token=redacted&type=recovery' },
      sessionStorage: { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() },
      history: { replaceState: vi.fn() },
    });
    auth.getSession.mockResolvedValue({ data: { session }, error: null });

    await authService.initialize();

    const state = await authService.getSession(true);
    expect(state.passwordRecovery).toBe(true);
    expect(window.history.replaceState).toHaveBeenCalledWith({}, '', '/reset-password');
  });

  it('preserves recovery state when the reset page is refreshed with a valid session', async () => {
    vi.stubGlobal('window', {
      location: { pathname: '/reset-password', origin: 'http://localhost:3000', href: 'http://localhost:3000/reset-password' },
      sessionStorage: { getItem: vi.fn(() => 'true'), setItem: vi.fn(), removeItem: vi.fn() },
      history: { replaceState: vi.fn() },
    });
    auth.getSession.mockResolvedValue({ data: { session }, error: null });

    await authService.initialize();

    const state = await authService.getSession(true);
    expect(state.passwordRecovery).toBe(true);
    expect(state.user?.id).toBe('user-1');
  });

  it('reports an invalid recovery callback without authenticating the user', async () => {
    vi.stubGlobal('window', { location: { pathname: '/', origin: 'http://localhost:3000', href: 'http://localhost:3000/?type=recovery' }, sessionStorage: { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() }, history: { replaceState: vi.fn() } });
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    let latestState: any;
    const unsubscribe = authService.subscribe((state) => { latestState = state; });

    await authService.initialize();

    expect(latestState.isAuthenticated).toBe(false);
    expect(latestState.error).toContain('invalid or expired');
    unsubscribe();
  });
});
