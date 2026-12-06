import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, TOKEN_KEY, api, type AdminUser } from './api';

interface AuthContextValue {
  token: string | null;
  user: AdminUser | null;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<AdminUser>;
  logout: () => void;
}

const ALLOWED_ROLES = ['ADMIN', 'MERCHANT'];

export function homePathFor(role: string | undefined): string {
  return role === 'MERCHANT' ? '/merchant' : '/dashboard';
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<string | null>(null);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setError(null);
  }, []);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    api
      .me(token)
      .then((current) => {
        if (!ALLOWED_ROLES.includes(current.role)) {
          throw new ApiError(403, 'FORBIDDEN', 'Akun ini tidak memiliki akses ke console.');
        }
        setUser(current);
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.code === 'NETWORK_ERROR') {
          setError(err.message);
        } else {
          setError(err instanceof Error ? err.message : 'Sesi tidak valid.');
          localStorage.removeItem(TOKEN_KEY);
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [token]);

  const login = useCallback(async (email: string, password: string) => {
    const response = await api.login(email, password);
    if (!ALLOWED_ROLES.includes(response.user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Akun ini tidak memiliki akses ke console.');
    }
    localStorage.setItem(TOKEN_KEY, response.token);
    setToken(response.token);
    setUser(response.user);
    setError(null);
    return response.user;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ token, user, loading, error, login, logout }),
    [token, user, loading, error, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
