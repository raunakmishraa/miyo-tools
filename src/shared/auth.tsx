import { Skeleton } from '../components/Skeleton';
import React, { createContext, useCallback, useContext, useMemo, useEffect, useState } from 'react';
import type { EntitlementSummary, MeResponse, UserProfile } from '../../contracts/index.ts';
import { workspaceApi } from './apiClient';
import { clearPendingDraft } from './draftStorage';
import { SignInModal } from '../components/SignInModal';

import { supabase } from './supabase';
import { loadWorkspace, clearWorkspace } from './apiClient';

interface AuthContextValue {
  isAuthenticated: boolean;
  user: UserProfile | null;
  entitlement: EntitlementSummary | null;
  counts: { activeLinks: number; savedQrCodes: number };
  refreshMe: () => void;
  signOut: () => Promise<void>;
  authError: string;
  promptSignIn: (returnRoute?: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [ready, setReady] = useState(false);
  const [authError, setError] = useState('');
  useEffect(() => {
    let revision = 0;
    let currentUser = '';
    let active = '';
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const current = ++revision;
      if (!session) {
        active = '';
        currentUser = '';
        clearWorkspace();
        setMe(null);
        setReady(true);
        if (event === 'SIGNED_OUT') {
          clearPendingDraft();
          setError('');
        }
        return;
      }
      if (active === session.access_token) return;
      if (currentUser && currentUser !== session.user.id) {
        clearWorkspace();
        clearPendingDraft();
        setReady(false);
        setMe(null);
      }
      currentUser = session.user.id;
      // Do not call back into Auth while the SDK holds its session lock.
      setTimeout(async () => {
        if (current !== revision) return;
        try {
          const { data, error } = await supabase.auth.getUser(session.access_token);
          if (error || !data.user?.email || data.user.is_anonymous)
            throw Error('Session verification failed. Sign in again.');
          if (current !== revision) return;
          const next = await loadWorkspace(data.user, () => current === revision);
          if (current !== revision) return;
          active = session.access_token;
          setMe(next);
          setModalOpen(false);
          setError('');
        } catch (e) {
          if (current !== revision) return;
          active = '';
          clearWorkspace();
          setMe(null);
          setError(e instanceof Error ? e.message : 'Unable to open workspace.');
        } finally {
          if (current === revision) setReady(true);
        }
      }, 0);
    });
    return () => {
      revision++;
      subscription.unsubscribe();
    };
  }, []);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalReturnRoute, setModalReturnRoute] = useState('/');

  const refreshMe = useCallback(() => {
    setMe(workspaceApi.getMe());
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      window.alert('Sign out failed. Check your connection and retry.');
      return;
    }
    clearWorkspace();
    clearPendingDraft();
    setMe(null);
    sessionStorage.removeItem('miyo-return');
    location.replace('/');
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
      authError,
      signOut,

      promptSignIn,
    }),
    [me, refreshMe, authError, signOut, promptSignIn],
  );

  return (
    <AuthContext.Provider value={value}>
      {ready ? (
        children
      ) : (
        <Skeleton shell />
      )}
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
