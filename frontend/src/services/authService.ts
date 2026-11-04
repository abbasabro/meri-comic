/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { User } from '../types/comic';
import { comicService } from './comicService';

const AUTH_KEY = 'meri_comic_auth_session_v1';

export interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  isMockAuth: boolean;
}

class AuthService {
  private listeners: ((state: AuthState) => void)[] = [];

  constructor() {
    // Check if session exists; default to logged-in with seed user for instant FYP demonstration
    if (!localStorage.getItem(AUTH_KEY)) {
      localStorage.setItem(AUTH_KEY, 'true');
    }
  }

  async getSession(): Promise<AuthState> {
    const isAuthed = localStorage.getItem(AUTH_KEY) === 'true';
    if (!isAuthed) {
      return { isAuthenticated: false, user: null, isMockAuth: true };
    }
    const user = await comicService.getCurrentUser();
    return { isAuthenticated: true, user, isMockAuth: true };
  }

  async login(email: string, _password: string): Promise<User> {
    // Labelled Mock Auth (FYP Prototype Mode)
    await new Promise(r => setTimeout(r, 600));
    const user = await comicService.getCurrentUser();
    user.email = email;
    await comicService.updateUser(user);
    localStorage.setItem(AUTH_KEY, 'true');
    this.notify({ isAuthenticated: true, user, isMockAuth: true });
    return user;
  }

  async signUp(displayName: string, email: string, _password: string): Promise<User> {
    await new Promise(r => setTimeout(r, 600));
    const user = await comicService.getCurrentUser();
    user.displayName = displayName;
    user.email = email;
    await comicService.updateUser(user);
    localStorage.setItem(AUTH_KEY, 'true');
    this.notify({ isAuthenticated: true, user, isMockAuth: true });
    return user;
  }

  async logout(): Promise<void> {
    localStorage.removeItem(AUTH_KEY);
    this.notify({ isAuthenticated: false, user: null, isMockAuth: true });
  }

  subscribe(listener: (state: AuthState) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify(state: AuthState) {
    this.listeners.forEach(l => l(state));
  }
}

export const authService = new AuthService();
