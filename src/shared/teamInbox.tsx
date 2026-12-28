import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { supabase } from './supabase';

const Inbox = createContext({ unread: false, check: (_seen?: string[]) => {} });
export const useInbox = () => useContext(Inbox);

export function TeamInbox({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [owner, setOwner] = useState<string | null>(null);
  const revision = useRef(0);
  const uid = user?.id;
  const check = useCallback(
    (seen: string[] = []) => {
      if (!uid || document.hidden) return;
      const id = ++revision.current;
      supabase.rpc('miyo_team_unread', { seen }).then(({ data, error }) => {
        if (!error && revision.current === id) setOwner(data === true ? uid : null);
      });
    },
    [uid],
  );
  useEffect(() => {
    if (!uid) setOwner(null);
    if (!uid || pathname === '/app/teams') return;
    const refresh = () => check();
    refresh();
    const timer = setInterval(refresh, 45000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      revision.current++;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [uid, pathname, check]);
  return (
    <Inbox.Provider value={{ unread: !!uid && owner === uid, check }}>{children}</Inbox.Provider>
  );
}

export function TeamDot() {
  const { unread } = useInbox();
  return unread ? (
    <span
      role="img"
      aria-label="Unread team updates"
      className="inline-block size-3 shrink-0 rounded-full bg-red-600 ring-2 ring-white"
    />
  ) : null;
}
