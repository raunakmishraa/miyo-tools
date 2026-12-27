import type { Env } from './types.ts';
import { handleRedirect } from './redirect/handler.ts';
import { handleAuth } from './auth/handler.ts';
import { handleApi } from './api/handler.ts';
import { applySecurityHeaders, errorResponse } from './security/headers.ts';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const requestId = crypto.randomUUID();

    // 1. Dedicated fast public redirect path (/r/{code})
    if (pathname.startsWith('/r/')) {
      const code = pathname.slice(3);
      return handleRedirect(request, env, code);
    }

    // 2. Same-origin API endpoints (/api/v1/*)
    if (pathname.startsWith('/api/v1')) {
      return handleApi(request, env, pathname, requestId);
    }
    if (pathname.startsWith('/api/')) {
      return errorResponse(404, 'NOT_FOUND', 'API endpoint not found.', requestId);
    }

    // 3. OAuth BFF handlers
    if (
      pathname === '/auth/google' ||
      pathname === '/auth/callback' ||
      pathname === '/auth/logout'
    ) {
      return handleAuth(request, env, pathname, requestId);
    }

    // 4. Static assets and SPA fallback served via Cloudflare Assets binding
    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);
    const contentType = headers.get('Content-Type') ?? '';
    if (contentType.includes('text/html')) {
      applySecurityHeaders(headers, false);
    }
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  },
};
