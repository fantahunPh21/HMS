import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Permission, Role } from '@hms/shared';
import { DEFAULT_ROLE_PERMISSIONS } from '@hms/shared';
import { apiRequest } from '../lib/api.js';

export interface AuthSession {
  token: string;
  refreshToken?: string;
  staffId: string;
  name: string;
  role: Role;
}

interface AuthContextValue {
  session: AuthSession | null;
  permissions: Permission[];
  /** Full login (guide Section 8): standard login for setup, once per device/session. */
  login: (session: AuthSession) => void;
  /** PIN quick-switch (guide Section 8): swap the active staff member on a shared terminal without a full re-login. */
  switchUser: (session: AuthSession) => void;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const SESSION_STORAGE_KEY = 'hms.session';

function readStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

function writeStoredSession(session: AuthSession | null): void {
  try {
    if (session) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Private browsing / storage disabled — session won't survive a reload.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => readStoredSession());

  useEffect(() => {
    writeStoredSession(session);
  }, [session]);

  const logout = async () => {
    try {
      // The refresh token travels in the httpOnly cookie; the body covers older saved sessions.
      await apiRequest('/api/auth/logout', {
        method: 'POST',
        body: { refreshToken: session?.refreshToken },
        skipAutoRefresh: true,
      }).catch(() => {});
    } finally {
      setSession(null);
      writeStoredSession(null);
    }
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      permissions: session ? [...DEFAULT_ROLE_PERMISSIONS[session.role]] : [],
      login: setSession,
      switchUser: setSession,
      logout,
    }),
    [session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
