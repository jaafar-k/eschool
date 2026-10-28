import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, clearLegacyTokenStorage, type User } from './lib/api';

type AuthState = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  /** After org-admin branch switch - update cached user.schoolId. */
  setUserFromSwitch: (user: User) => void;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener('eschool:auth-expired', onExpired);
    return () => window.removeEventListener('eschool:auth-expired', onExpired);
  }, []);

  useEffect(() => {
    clearLegacyTokenStorage();
    api
      .restoreSession()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login(email, password);
    if (res.user.role !== 'ADMIN' && res.user.role !== 'ORG_ADMIN') {
      await api.logout();
      throw new Error('Admin access only');
    }
    setUser(res.user);
  }, []);

  const logout = useCallback(() => {
    void api.logout();
    setUser(null);
  }, []);

  const setUserFromSwitch = useCallback((next: User) => {
    setUser(next);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, logout, setUserFromSwitch }),
    [user, loading, login, logout, setUserFromSwitch],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside provider');
  return ctx;
}
