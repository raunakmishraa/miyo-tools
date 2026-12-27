export interface Env {
  ASSETS: Fetcher;
  PUBLIC_ORIGIN: string;
  SUPPORT_CONTACT: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_SECRET_KEY?: string;
  SESSION_ENCRYPTION_KEY?: string;
  QUOTA_HMAC_KEY?: string;
  CSRF_SECRET?: string;
}

export interface SessionRecord {
  id_hash: string;
  user_id: string;
  csrf_token: string;
  encrypted_access_token: string;
  encrypted_refresh_token: string;
  expires_at: string;
  last_auth_at: string;
  revoked_at: string | null;
}
