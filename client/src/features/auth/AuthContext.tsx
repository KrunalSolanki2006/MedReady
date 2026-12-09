import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Permission } from '@medrelay/shared';
import { apiFetch, ensureClientCsrfToken, setCsrfToken } from '../../lib/apiClient';
import type { AuthPrincipal } from '../../types/api';

interface AuthContextValue {
  principal: AuthPrincipal | null;
  loading: boolean;
  authError: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  can: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [principal, setPrincipal] = useState<AuthPrincipal | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    try {
      await ensureClientCsrfToken();
      const me = await apiFetch<AuthPrincipal>('/api/v1/auth/me');
      setPrincipal(me);
      setAuthError(null);
    } catch {
      setPrincipal(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    const res = await apiFetch<{ user: AuthPrincipal; csrfToken: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setCsrfToken(res.csrfToken);
    setPrincipal(res.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch<{ loggedOut: boolean }>('/api/v1/auth/logout', { method: 'POST' });
    } finally {
      setCsrfToken(null);
      setPrincipal(null);
    }
  }, []);

  const can = useCallback(
    (permission: Permission) => {
      if (!principal) return false;
      return principal.permissions.includes(permission);
    },
    [principal]
  );

  return (
    <AuthContext.Provider
      value={{
        principal,
        loading,
        authError,
        login,
        logout,
        refreshSession,
        can,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
