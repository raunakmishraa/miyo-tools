import { createClient } from '@supabase/supabase-js';
import * as defaults from '../../contracts/project.ts';
export const projectUrl = import.meta.env.VITE_SUPABASE_URL || defaults.projectUrl;
export const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || defaults.publishableKey;
export const supabase = createClient(projectUrl, publishableKey,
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
