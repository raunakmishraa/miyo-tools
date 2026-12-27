import type { Env } from '../types.ts';
import { errorResponse, jsonResponse } from '../security/headers.ts';

// Workspace calls now use Supabase RPC with the member's verified access token.
export async function handleApi(
  request: Request,
  env: Env,
  pathname: string,
  requestId: string,
): Promise<Response> {
  if (pathname === '/api/v1/health' && request.method === 'GET') {
    return jsonResponse({
      status: 'ok',
      configured: Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY),
    });
  }
  return errorResponse(404, 'NOT_FOUND', 'API endpoint not found.', requestId);
}
