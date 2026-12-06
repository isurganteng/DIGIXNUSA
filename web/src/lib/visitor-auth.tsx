'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  VISITOR_TOKEN_KEY,
  VisitorApiError,
  visitorApi,
  type VisitorProfile,
  type VisitorUser,
} from './visitor-api';

interface VisitorAuthValue {
  token: string | null;
  user: VisitorUser | null;
  profile: VisitorProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: {
    email: string;
    password: string;
    fullName: string;
    phoneNumber?: string;
    marketingOptIn?: boolean;
  }) => Promise<void>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  setProfile: (profile: VisitorProfile) => void;
}

const VisitorAuthContext = createContext<VisitorAuthValue | null>(null);

export function VisitorAuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(VISITOR_TOKEN_KEY);
  });
  const [profile, setProfile] = useState<VisitorProfile | null>(null);
  const [loading, setLoading] = useState(Boolean(token));

  const logout = useCallback(() => {
    localStorage.removeItem(VISITOR_TOKEN_KEY);
    setToken(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!token) return;
    const current = await visitorApi.profile(token);
    setProfile(current);
  }, [token]);

  useEffect(() => {
    if (!token) {
      setProfile(null);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    visitorApi
      .profile(token)
      .then((current) => {
        if (!active) return;
        if (current.role !== 'VISITOR' && current.role !== 'ADMIN') {
          throw new VisitorApiError(403, 'FORBIDDEN', 'Akun ini bukan akun pengunjung.');
        }
        setProfile(current);
      })
      .catch(() => {
        if (!active) return;
        localStorage.removeItem(VISITOR_TOKEN_KEY);
        setToken(null);
        setProfile(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const applyAuth = useCallback((result: { token: string; user: VisitorUser }) => {
    if (result.user.role !== 'VISITOR' && result.user.role !== 'ADMIN') {
      throw new VisitorApiError(403, 'FORBIDDEN', 'Akun ini bukan akun pengunjung.');
    }
    localStorage.setItem(VISITOR_TOKEN_KEY, result.token);
    setToken(result.token);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await visitorApi.login(email, password);
      applyAuth(result);
    },
    [applyAuth],
  );

  const register = useCallback(
    async (input: {
      email: string;
      password: string;
      fullName: string;
      phoneNumber?: string;
      marketingOptIn?: boolean;
    }) => {
      const result = await visitorApi.register(input);
      applyAuth(result);
    },
    [applyAuth],
  );

  const user = useMemo<VisitorUser | null>(
    () =>
      profile
        ? {
            userId: profile.user_id,
            email: profile.email,
            fullName: profile.full_name,
            role: profile.role,
            status: profile.status,
          }
        : null,
    [profile],
  );

  const value = useMemo<VisitorAuthValue>(
    () => ({
      token,
      user,
      profile,
      loading,
      login,
      register,
      logout,
      refreshProfile,
      setProfile,
    }),
    [token, user, profile, loading, login, register, logout, refreshProfile],
  );

  return <VisitorAuthContext.Provider value={value}>{children}</VisitorAuthContext.Provider>;
}

export function useVisitorAuth(): VisitorAuthValue {
  const context = useContext(VisitorAuthContext);
  if (!context) throw new Error('useVisitorAuth must be used inside VisitorAuthProvider');
  return context;
}
