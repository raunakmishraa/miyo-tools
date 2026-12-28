import type { Context } from '@netlify/edge-functions';
import { rootAlias } from '../../contracts/validation.ts';
import { projectUrl, publishableKey } from '../../contracts/project.ts';
import { handleRedirect } from '../../server/redirect/handler.ts';
import { handleApi } from '../../server/api/handler.ts';

const env = {
  SUPABASE_URL: globalThis.Netlify?.env.get('VITE_SUPABASE_URL') || projectUrl,
  SUPABASE_PUBLISHABLE_KEY: globalThis.Netlify?.env.get('VITE_SUPABASE_PUBLISHABLE_KEY') || publishableKey,
};

export default function routes(request: Request, context: Context) {
  const { pathname } = new URL(request.url);
  if (pathname.startsWith('/api/')) {
    return handleApi(request, env, pathname, crypto.randomUUID());
  }
  const code = pathname.startsWith('/r/')
    ? pathname.slice(3).replace(/\/$/, '')
    : rootAlias(pathname);
  if (code) return handleRedirect(request, env, code, context);
  // Reserved paths continue through Netlify's static files and SPA rewrite.
  return context.next();
}
