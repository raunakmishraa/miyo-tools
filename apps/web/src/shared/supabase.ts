import { createClient } from '@supabase/supabase-js';

// Public project identifiers only. No service credential in the SPA.
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL || 'https://szoslqaofwqhouulpmzo.supabase.co',
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_t6Lz-KZuMVJgoh7xwmc2Hg_2pZRWfFm',
  {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);
export const callback = location.origin + '/auth/callback';
