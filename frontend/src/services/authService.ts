import type { Session, User as SupabaseUser } from '@supabase/supabase-js';
import { getSupabaseClient } from '../lib/supabase';
import { ApiError, apiRequest } from './apiClient';
import { User } from '../types/comic';

export interface AuthState {
  status: 'loading' | 'authenticated' | 'unauthenticated';
  isAuthenticated: boolean;
  user: User | null;
  session: Session | null;
  passwordRecovery: boolean;
  isMockAuth: false;
  error: string | null;
}

interface BackendIdentity {
  id: string;
  email?: string | null;
  display_name?: string | null;
}

export interface SignUpResult {
  user: User | null;
  confirmationRequired: boolean;
}

export function isAuthRateLimitError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /rate.?limit|too many|over_email_send_rate_limit/i.test(message);
}

export function authErrorMessage(error: unknown, fallback = 'Authentication failed. Please try again.'): string {
  if (isAuthRateLimitError(error)) {
    return 'Too many email requests were sent. Please wait before requesting another email.';
  }
  const message = error instanceof Error ? error.message : '';
  if (/invalid login credentials/i.test(message)) return 'Invalid email or password.';
  if (/email not confirmed/i.test(message)) return 'Please confirm your email before signing in.';
  if (/expired|invalid.*recovery|session.*expired/i.test(message)) return 'This recovery session is invalid or expired. Request a new reset email.';
  return message || fallback;
}

const loadingState = (): AuthState => ({ status: 'loading', isAuthenticated: false, user: null, session: null, passwordRecovery: false, isMockAuth: false, error: null });
const RECOVERY_MARKER = 'meri_comic_password_recovery_active_v1';

class AuthService {
  private listeners: ((state: AuthState) => void)[] = [];
  private state: AuthState = loadingState();
  private cleanupSubscription: (() => void) | null = null;
  private sessionApplyPromise: Promise<AuthState> | null = null;

  async getSession(passwordRecovery = false): Promise<AuthState> {
    try {
      const { data, error } = await getSupabaseClient().auth.getSession();
      if (error) throw error;
      return this.applySession(data.session, passwordRecovery);
    } catch (error) {
      const state: AuthState = { ...loadingState(), status: 'unauthenticated', error: this.safeMessage(error) };
      this.state = state;
      this.notify(state);
      return state;
    }
  }

  async initialize(): Promise<void> {
    try {
      const { data: { subscription } } = getSupabaseClient().auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          this.markRecoveryActive();
          this.ensureRecoveryRoute();
        }
        if (event === 'SIGNED_OUT') this.clearRecoveryMarker();
        void this.applySession(session, event === 'PASSWORD_RECOVERY' || this.isRecoveryActive());
      });
      this.cleanupSubscription = () => subscription.unsubscribe();
      const recoveryCallback = this.isRecoveryCallback() || this.hasRecoveryUrlSignal() || this.isRecoveryActive();
      if (recoveryCallback && this.hasRecoveryUrlSignal()) {
        this.markRecoveryActive();
        this.ensureRecoveryRoute();
      }
      const state = await this.getSession(recoveryCallback);
      if (recoveryCallback && !state.session) {
        const expiredState: AuthState = { ...state, error: 'This recovery link is invalid or expired. Request a new password reset email.' };
        this.state = expiredState;
        this.notify(expiredState);
      }
    } catch (error) {
      const state: AuthState = { ...loadingState(), status: 'unauthenticated', error: this.safeMessage(error) };
      this.state = state;
      this.notify(state);
    }
  }

  async login(email: string, password: string): Promise<User> {
    const { data, error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
    if (error || !data.session) throw error || new Error('Unable to create an authenticated session');
    if (!data.user || !data.session.user || data.user.id !== data.session.user.id) {
      throw new Error('Supabase returned an incomplete authenticated session. Please try signing in again.');
    }
    const state = await this.applySession(data.session);
    if (!state.user) throw new Error(state.error || 'Unable to validate the authenticated session. Please try again.');
    return state.user;
  }

  async signUp(displayName: string, email: string, password: string): Promise<SignUpResult> {
    const { data, error } = await getSupabaseClient().auth.signUp({ email, password, options: { data: { display_name: displayName } } });
    if (error) throw error;
    if (!data.session) return { user: null, confirmationRequired: Boolean(data.user) };
    const state = await this.applySession(data.session);
    return { user: state.user, confirmationRequired: false };
  }

  async resetPassword(email: string): Promise<void> {
    const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    if (error) throw error;
  }

  async resendConfirmation(email: string): Promise<void> {
    const { error } = await getSupabaseClient().auth.resend({ type: 'signup', email });
    if (error) throw error;
  }

  async logout(): Promise<void> {
    const { error } = await getSupabaseClient().auth.signOut();
    if (error) throw error;
    this.clearRecoveryMarker();
  }

  async updatePassword(password: string): Promise<void> {
    const { error } = await getSupabaseClient().auth.updateUser({ password });
    if (error) throw error;
  }

  private isRecoveryCallback(): boolean {
    return typeof window !== 'undefined' && window.location.pathname === '/reset-password';
  }

  private hasRecoveryUrlSignal(): boolean {
    if (typeof window === 'undefined') return false;
    const url = new URL(window.location.href || `${window.location.origin}${window.location.pathname}`);
    return url.searchParams.get('type') === 'recovery' || /(?:^|&)type=recovery(?:&|$)/.test(url.hash.replace(/^#/, ''));
  }

  private isRecoveryActive(): boolean {
    return typeof window !== 'undefined' && Boolean(window.sessionStorage?.getItem(RECOVERY_MARKER) === 'true');
  }

  private markRecoveryActive(): void {
    window.sessionStorage?.setItem(RECOVERY_MARKER, 'true');
  }

  private clearRecoveryMarker(): void {
    window.sessionStorage?.removeItem(RECOVERY_MARKER);
  }

  private ensureRecoveryRoute(): void {
    if (typeof window === 'undefined' || window.location.pathname === '/reset-password') return;
    window.history.replaceState({}, '', '/reset-password');
  }

  subscribe(listener: (state: AuthState) => void): () => void {
    this.listeners.push(listener);
    listener(this.state);
    return () => { this.listeners = this.listeners.filter(current => current !== listener); };
  }

  dispose(): void {
    this.cleanupSubscription?.();
    this.cleanupSubscription = null;
  }

  private async applySession(session: Session | null, passwordRecovery = false): Promise<AuthState> {
    if (this.sessionApplyPromise) return this.sessionApplyPromise;
    this.sessionApplyPromise = this.applySessionInternal(session, passwordRecovery);
    try {
      return await this.sessionApplyPromise;
    } finally {
      this.sessionApplyPromise = null;
    }
  }

  private async applySessionInternal(session: Session | null, passwordRecovery = false): Promise<AuthState> {
    if (!session) {
      const state: AuthState = { ...loadingState(), status: 'unauthenticated' };
      this.state = state;
      this.notify(state);
      return state;
    }

    try {
      const identity = await apiRequest<BackendIdentity>('/api/v1/auth/me');
      const state: AuthState = { status: 'authenticated', isAuthenticated: true, user: this.toAppUser(session.user, identity), session, passwordRecovery, isMockAuth: false, error: null };
      this.state = state;
      this.notify(state);
      return state;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await getSupabaseClient().auth.signOut({ scope: 'local' });
        const state: AuthState = { ...loadingState(), status: 'unauthenticated', error: 'Supabase accepted the credentials, but the API rejected the access token. Check the backend JWT configuration.' };
        this.state = state;
        this.notify(state);
        return state;
      }

      // Keep a valid Supabase session usable while the backend is temporarily unavailable.
      const state: AuthState = { status: 'authenticated', isAuthenticated: true, user: this.toAppUser(session.user), session, passwordRecovery, isMockAuth: false, error: null };
      this.state = state;
      this.notify(state);
      return state;
    }
  }

  private toAppUser(authUser: SupabaseUser, identity?: BackendIdentity): User {
    const metadata = authUser.user_metadata as { display_name?: string; full_name?: string } | undefined;
    return {
      id: identity?.id || authUser.id,
      displayName: identity?.display_name || metadata?.display_name || metadata?.full_name || authUser.email?.split('@')[0] || 'Comic Creator',
      email: identity?.email || authUser.email || '',
      availableCredits: null, creditStatus: 'loading',
    };
  }

  private safeMessage(error: unknown): string {
    if (error instanceof Error && error.message) return error.message;
    return 'Authentication is currently unavailable.';
  }

  private notify(state: AuthState): void {
    this.listeners.forEach(listener => listener(state));
  }
}

export const authService = new AuthService();
