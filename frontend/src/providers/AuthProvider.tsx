import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { authService, AuthState } from '../services/authService';

interface AuthContextValue extends AuthState {
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [state, setState] = useState<AuthState>({
    status: 'loading', isAuthenticated: false, user: null, session: null, passwordRecovery: false, isMockAuth: false, error: null,
  });

  useEffect(() => {
    const unsubscribe = authService.subscribe(setState);
    void authService.initialize();
    return () => { unsubscribe(); authService.dispose(); };
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    ...state,
    refreshSession: async () => { await authService.getSession(); },
    logout: () => authService.logout(),
  }), [state]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
