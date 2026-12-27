import type { Env } from '../types.ts';
import {
  ERROR_CODES,
  validateCustomAlias,
  validateDestinationUrl,
  validateTitle,
} from '@miyo/contracts';
import { errorResponse, jsonResponse } from '../security/headers.ts';
import {
  parseCookie,
  sha256Hex,
  timingSafeEqual,
  verifySameOrigin,
} from '../security/crypto.ts';

/**
 * Same-origin management API under /api/v1/*.
 * Every JSON mutation requires a valid session cookie, matching Origin, and CSRF token
 * (except public guarded POST /api/v1/reports).
 */
export async function handleApi(
  request: Request,
  env: Env,
  pathname: string,
  requestId: string
): Promise<Response> {
  const isMutation = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method);
  const subPath = pathname.replace(/^\/api\/v1/, '') || '/';

  // Public guarded abuse report endpoint
  if (subPath === '/reports' && request.method === 'POST') {
    if (request.headers.get('Origin') && !verifySameOrigin(request, env.PUBLIC_ORIGIN)) {
      return errorResponse(403, ERROR_CODES.CSRF_INVALID, 'Invalid request origin.', requestId);
    }
    const body = (await request.json().catch(() => null)) as {
      code?: string;
      reason?: string;
      note?: string;
    } | null;
    if (!body?.code || !body.reason) {
      return errorResponse(
        422,
        ERROR_CODES.VALIDATION_ERROR,
        'Provide the Miyo link code and a reason.',
        requestId
      );
    }
    const allowedReasons = new Set([
      'phishing',
      'malware',
      'spam',
      'impersonation',
      'illegal_content',
      'other',
    ]);
    if (!allowedReasons.has(body.reason)) {
      return errorResponse(
        422,
        ERROR_CODES.VALIDATION_ERROR,
        'Select a valid report reason.',
        requestId
      );
    }
    if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
      return errorResponse(
        503,
        ERROR_CODES.DEPENDENCY_ERROR,
        'Report submission backend is not configured yet.',
        requestId
      );
    }
    const res = await fetch(new URL('/rest/v1/abuse_reports', env.SUPABASE_URL).toString(), {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_SECRET_KEY,
        Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        target_code: String(body.code).trim().slice(0, 48),
        reason: body.reason,
        note: body.note ? String(body.note).trim().slice(0, 500) : null,
      }),
    });
    if (!res.ok) {
      return errorResponse(503, ERROR_CODES.DEPENDENCY_ERROR, 'Could not submit report.', requestId);
    }
    return jsonResponse(
      {
        reference: `RPT-${requestId.slice(0, 8).toUpperCase()}`,
        message: 'Thank you. Your report has been queued for operator review.',
      },
      202
    );
  }

  // Health probe
  if (subPath === '/health' && request.method === 'GET') {
    return jsonResponse({
      status: 'ok',
      configured: Boolean(env.SUPABASE_URL && env.SUPABASE_SECRET_KEY),
    });
  }

  // Require configured Supabase backend for authenticated endpoints
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
    return errorResponse(
      503,
      ERROR_CODES.DEPENDENCY_ERROR,
      'Backend database is not configured yet.',
      requestId
    );
  }

  const sessionCookie = parseCookie(request, 'miyo_session');
  if (!sessionCookie) {
    return errorResponse(401, ERROR_CODES.UNAUTHORIZED, 'Sign in to continue.', requestId);
  }

  if (isMutation) {
    if (!verifySameOrigin(request, env.PUBLIC_ORIGIN)) {
      return errorResponse(403, ERROR_CODES.CSRF_INVALID, 'Invalid request origin.', requestId);
    }
    const csrfHeader = request.headers.get('X-CSRF-Token') ?? '';
    const sessionHash = await sha256Hex(sessionCookie);
    if (!csrfHeader || !timingSafeEqual(csrfHeader, sessionHash.slice(0, 32))) {
      return errorResponse(403, ERROR_CODES.CSRF_INVALID, 'Invalid security token.', requestId);
    }
  }

  // Validate link input helper for POST /links
  if (subPath === '/links' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as {
      destination?: string;
      title?: string;
      customAlias?: string;
    } | null;
    const managedHost = new URL(env.PUBLIC_ORIGIN).hostname;
    const urlCheck = validateDestinationUrl(body?.destination ?? '', [managedHost]);
    const titleCheck = validateTitle(body?.title ?? '');
    const aliasCheck = validateCustomAlias(body?.customAlias ?? '');
    const fieldErrors: Record<string, string> = {};
    if (!urlCheck.ok) fieldErrors.destination = urlCheck.error ?? 'Invalid URL.';
    if (!titleCheck.ok) fieldErrors.title = titleCheck.error ?? 'Invalid title.';
    if (!aliasCheck.ok) fieldErrors.customAlias = aliasCheck.error ?? 'Invalid alias.';
    if (Object.keys(fieldErrors).length > 0) {
      return errorResponse(
        422,
        ERROR_CODES.VALIDATION_ERROR,
        'Fix the highlighted fields and try again.',
        requestId,
        { fieldErrors }
      );
    }
  }

  return errorResponse(
    401,
    ERROR_CODES.UNAUTHORIZED,
    'Session expired or invalid. Sign in again to continue.',
    requestId
  );
}
