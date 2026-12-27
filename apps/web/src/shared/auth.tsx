import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { EntitlementSummary, MeResponse, UserProfile } from '@miyo/contracts';
import { localApi } from './apiClient';
import { clearPendingDraft } from './draftStorage';
import { SignInModal } from '../components/SignInModal';

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(^|; )${name}=([^;]+)`));
  return match ? (match[2] ?? null) : null;
}

interface AuthContextValue {
  isAuthenticated: boolean;
  user: UserProfile | null;
  entitlement: EntitlementSummary | null;
  counts: { activeLinks: number; savedQrCodes: number };
  refreshMe: () => void;
  signInLocal: (displayName?: string, email?: string) => void;
  signOut: () => void;
  deleteAccount: () => void;
  promptSignIn: (returnRoute?: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function parseSessionCookie(value: string): { access_token: string; refresh_token: string; expires_in: number } | null {
  try {
    const parsed = JSON.parse(value);
    if (parsed.access_token && parsed.refresh_token) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(() => {
    const cookie = getCookie('miyo_session');
    const parsed = cookie ? parseSessionCookie(cookie) : null;
    if (parsed) {
      const user: UserProfile = {
        id: 'supabase-user',
        email: parsed.access_token ? 'supabase@user' : 'member@miyo.example',
        displayName: 'Supabase User',
        workspaceId: 'supabase-ws-1',
        workspaceName: 'Supabase workspace',
        suspended: false,
        createdAt: new Date().toISOString(),
        lastAuthAt: new Date().toISOString(),
        authMode: 'supabase',
      };
      localApi.signInLocal(user.displayName, user.email);
      return localApi.getMe();
    }
    return localApi.getMe();
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [modalReturnRoute, setModalReturnRoute] = useState('/');

  const refreshMe = useCallback(() => {
    setMe(localApi.getMe());
  }, []);

  const signInLocal = useCallback((displayName?: string, email?: string) => {
    const next = localApi.signInLocal(displayName, email);
    setMe(next);
  }, []);

  const signOut = useCallback(() => {
    localApi.signOut();
    clearPendingDraft();
    setMe(null);
    document.cookie = 'miyo_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax';
  }, []);

  const deleteAccount = useCallback(() => {
    localApi.deleteAccount();
    clearPendingDraft();
    setMe(null);
    document.cookie = 'miyo_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax';
  }, []);

  const promptSignIn = useCallback((returnRoute = '/') => {
    setModalReturnRoute(returnRoute);
    setModalOpen(true);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      isAuthenticated: Boolean(me?.user),
      user: me?.user ?? null,
      entitlement: me?.entitlement ?? null,
      counts: me?.counts ?? { activeLinks: 0, savedQrCodes: 0 },
      refreshMe,
      signInLocal,
      signOut,
      deleteAccount,
      promptSignIn,
    }),
    [me, refreshMe, signInLocal, signOut, deleteAccount, promptSignIn]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <SignInModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        returnRoute={modalReturnRoute}
      />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
