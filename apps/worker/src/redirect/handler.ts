import type { Env } from '../types.ts';
import { applySecurityHeaders } from '../security/headers.ts';

const CODE_REGEX = /^[A-Za-z0-9_-]{3,48}$/;

function neutralPage(
  status: number,
  title: string,
  body: string,
  code: string
): Response {
  const safeCode = code.replace(/[^A-Za-z0-9_-]/g, '');
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="noindex,nofollow" />
  <title>${title} · Miyo Tools</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;
      font-family:Inter,system-ui,-apple-system,sans-serif;background:#F7F9F8;color:#101820}
    main{max-width:440px;width:100%;background:#FFFFFF;border:1px solid #DFE6E3;
      border-radius:16px;padding:32px;box-sizing:border-box}
    h1{font-size:22px;margin:0 0 10px;line-height:1.3}
    p{font-size:15px;line-height:1.5;color:#52615C;margin:0 0 24px}
    .actions{display:flex;flex-wrap:wrap;gap:12px}
    a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;
      padding:0 16px;border-radius:10px;text-decoration:none;font-size:14px;font-weight:500}
    .primary{background:#10B981;color:#101820}
    .secondary{border:1px solid #74847E;color:#101820}
    @media(prefers-color-scheme:dark){
      body{background:#101820;color:#F4F8F7}
      main{background:#19252D;border-color:#35454D}
      p{color:#B6C6C1}
      .secondary{border-color:#879C95;color:#F4F8F7}
    }
  </style>
</head>
<body>
  <main>
    <h1>${title}</h1>
    <p>${body}</p>
    <div class="actions">
      <a class="primary" href="/">Go to Miyo Tools</a>
      <a class="secondary" href="/report${safeCode ? `?code=${safeCode}` : ''}">Report link</a>
    </div>
  </main>
</body>
</html>`;
  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  applySecurityHeaders(headers, false);
  return new Response(html, { status, headers });
}

/**
 * Isolated public redirect path: GET and HEAD /{code} and legacy /r/{code}.
 * Zero session lookup, zero quotas, zero cookies, zero analytics script.
 */
export async function handleRedirect(
  request: Request,
  env: Env,
  rawCode: string
): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' },
    });
  }

  let code = '';
  try {
    code = decodeURIComponent(rawCode).trim();
  } catch {
    return neutralPage(404, 'Link not found', 'This short link does not exist.', '');
  }

  if (!CODE_REGEX.test(code)) {
    return neutralPage(404, 'Link not found', 'This short link does not exist.', '');
  }

  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) {
    return neutralPage(
      503,
      'Service temporarily unavailable',
      'Redirect lookup is not configured on this deployment yet. Please try again shortly.',
      code
    );
  }

  try {
    const endpoint = new URL('/rest/v1/rpc/miyo_resolve', env.SUPABASE_URL);
    endpoint.searchParams.set('short_code',code);

    const headers = { apikey: env.SUPABASE_PUBLISHABLE_KEY, Accept: 'application/json' };
    const resolve = () => fetch(endpoint, { headers });
    const count = request.method === 'GET' && !/prefetch/i.test(
      request.headers.get('sec-purpose') || request.headers.get('purpose') || ''
    );
    // Count and resolve in one round trip. Never retry a counting request.
    let res: Response;
    if (count) {
      const visit = new URL('/rest/v1/rpc/miyo_visit', env.SUPABASE_URL);
      const result = await fetch(visit, {
        method: 'POST',
        headers: {...headers, 'Content-Type':'application/json'},
        body: JSON.stringify({short_code:code, qr_source:new URL(request.url).searchParams.get('qr')}),
      }).catch(()=>null);
      res = result?.ok ? result : await resolve();
    } else {
      res = await resolve();
    }

    if (!res.ok) {
      return neutralPage(
        503,
        'Unable to resolve link',
        'A temporary issue prevented opening this link. Please retry in a moment.',
        code
      );
    }

    const rows = (await res.json()) as Array<{
      status: string;
      destination: string | null;
    }>;
    const row = rows[0];
    if (!row) {
      return neutralPage(
        404,
        'Link not found',
        'This Miyo short link does not exist or may have been mistyped.',
        code
      );
    }

    if (row.status === 'deleted') {
      return neutralPage(
        410,
        'Link removed',
        'This short link was permanently removed by its owner.',
        code
      );
    }

    if (row.status === 'paused' || row.status === 'blocked' || !row.destination) {
      return neutralPage(
        403,
        'Link unavailable',
        'This link is currently unavailable. If you believe this is unsafe, please report it.',
        code
      );
    }

    return new Response(null, {
      status: 302,
      headers: {
        Location: row.destination,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return neutralPage(
      503,
      'Unable to resolve link',
      'A temporary issue prevented opening this link. Please retry in a moment.',
      code
    );
  }
}
