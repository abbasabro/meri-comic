import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { authService, AuthState } from '../services/authService';
import { creditService } from '../services/creditService';

interface AuthContextValue extends AuthState {
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [state, setState] = useState<AuthState>({
    status: 'loading', isAuthenticated: false, user: null, session: null, passwordRecovery: false, isMockAuth: false, error: null,
  });
  const [credits, setCredits] = useState(creditService.snapshot);
  useEffect(() => creditService.subscribe(() => setCredits(creditService.snapshot())), []);
  useEffect(() => {
    creditService.setOwner(state.user?.id || null);
    if (state.isAuthenticated) void creditService.refresh();
  }, [state.user?.id, state.isAuthenticated]);

  useEffect(() => {
    const unsubscribe = authService.subscribe(setState);
    void authService.initialize();
    return () => { unsubscribe(); authService.dispose(); };
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    ...state,
    user: state.user ? { ...state.user, availableCredits: creditService.ownerId() === state.user.id ? credits.balance : null, creditStatus: creditService.ownerId() === state.user.id ? credits.status : 'loading' } : null,
    refreshSession: async () => { await authService.getSession(); },
    logout: () => authService.logout(),
  }), [state, credits]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
