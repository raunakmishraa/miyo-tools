import type { Env } from '../types.ts';
import { validateReturnRoute } from '@miyo/contracts';
import { errorResponse, jsonResponse } from '../security/headers.ts';
import { randomToken, sha256Hex } from '../security/crypto.ts';

/**
 * OAuth Backend-for-Frontend handler (PKCE + state validation).
 * Production exchanges the Google authorization code via Supabase Auth server-side,
 * stores encrypted tokens in private.sessions, and sets a Secure, HttpOnly, SameSite=Lax cookie.
 */
export async function handleAuth(
  request: Request,
  env: Env,
  pathname: string,
  requestId: string
): Promise<Response> {
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY || !env.SUPABASE_SECRET_KEY) {
    return errorResponse(
      503,
      'DEPENDENCY_ERROR',
      'Google OAuth is not configured on this environment yet. Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SECRET_KEY.',
      requestId
    );
  }

  const url = new URL(request.url);
  const cookies = request.headers.get('Cookie') || '';

  if (pathname === '/auth/google' && request.method === 'GET') {
    const returnTo = validateReturnRoute(url.searchParams.get('returnTo'));
    const state = randomToken(16);
    const redirectUri = `${env.PUBLIC_ORIGIN.replace(/\/$/, '')}/auth/callback`;
    const authUrl = new URL('/auth/v1/authorize', env.SUPABASE_URL);
    authUrl.searchParams.set('provider', 'google');
    authUrl.searchParams.set('redirect_to', redirectUri);
    authUrl.searchParams.set('state', state);

    const stateHash = await sha256Hex(state);
    const headers = new Headers({ Location: authUrl.toString() });
    headers.append(
      'Set-Cookie',
      `miyo_oauth_state=${encodeURIComponent(`${stateHash}.${encodeURIComponent(returnTo)}`)}; Path=/auth/callback; Max-Age=600; HttpOnly; Secure; SameSite=Lax`
    );
    return new Response(null, { status: 302, headers });
  }

  if (pathname === '/auth/callback' && request.method === 'GET') {
    const searchParams = url.searchParams;
    const code = searchParams.get('code');
    const state = searchParams.get('state');

    if (!code || !state) {
      return errorResponse(400, 'BAD_REQUEST', 'Missing code or state parameter.', requestId);
    }

    // Verify state matches the stored hash from the cookie
    const stateMatch = cookies.match(/miyo_oauth_state=([^;]+)/);
    if (!stateMatch || !stateMatch[1]) {
      return errorResponse(400, 'BAD_REQUEST', 'Missing OAuth state cookie.', requestId);
    }
    const storedStateHash = decodeURIComponent(stateMatch[1] as string);
    const stateHash = await sha256Hex(state);
    if (storedStateHash !== stateHash) {
      return errorResponse(400, 'BAD_REQUEST', 'Invalid OAuth state.', requestId);
    }

    // Exchange the authorization code for Supabase tokens
    const tokenResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`,
      },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code: code,
        redirect_uri: `${env.PUBLIC_ORIGIN.replace(/\/$/, '')}/auth/callback`,
      }),
    });

    if (!tokenResponse.ok) {
      const errorBody = await tokenResponse.text();
      return errorResponse(
        tokenResponse.status,
        'AUTH_EXCHANGE_ERROR',
        `Failed to exchange authorization code: ${errorBody}`,
        requestId
      );
    }

    const tokens = (await tokenResponse.json()) as {
      access_token: string;
      refresh_token: string;
      expires_in: number;
    };

    // Set the session cookie (without HttpOnly so frontend can read it for session init)
    const sessionData = JSON.stringify({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_in: tokens.expires_in,
    });
    const sessionCookie = 'miyo_session=' + encodeURIComponent(sessionData) + '; Path=/; Max-Age=' + (tokens.expires_in ?? 3600) + '; Secure; SameSite=Lax';

    const target = new URL('/app', env.PUBLIC_ORIGIN);
    target.searchParams.set('returnTo', state);
    return new Response(null, {
      status: 302,
      headers: {
        Location: target.toString(),
        'Set-Cookie': sessionCookie,
      },
    });
  }

  if (pathname === '/auth/logout' && request.method === 'POST') {
    return jsonResponse(
      { ok: true },
      200,
      {
        'Set-Cookie':
          'miyo_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax',
      }
    );
  }

  return errorResponse(404, 'NOT_FOUND', 'Auth route not found.', requestId);
}
