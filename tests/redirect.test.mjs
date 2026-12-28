import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRedirect } from '../server/redirect/handler.ts';

test('redirect returns before analytics and excludes HEAD and prefetch', {timeout:2000}, async t => {
  const env = {SUPABASE_URL:'https://db.invalid', SUPABASE_PUBLISHABLE_KEY:'test'};
  const pending = [];
  const ctx = {waitUntil: task => pending.push(task)};
  const gate = Promise.withResolvers();
  const destination = 'https://example.org/';
  const counts = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.pathname.endsWith('/miyo_lookup')) {
      return Response.json([{link_id:'first',status:'active',destination}]);
    }
    assert.equal(url.pathname,'/rest/v1/rpc/miyo_count_visit');
    counts.push(JSON.parse(options.body));
    return gate.promise;
  });
  for (const init of [{}, {method:'HEAD'}, {headers:{purpose:'prefetch'}}]) {
    const request = new Request('https://short.invalid/demo?qr=sample',init);
    const result = await handleRedirect(request, env, 'demo', ctx);
    assert.equal(result.status,302);
    assert.equal(result.headers.get('location'),destination);
    assert.equal(result.headers.get('cache-control'),'no-store');
  }
  assert.deepEqual(counts,[{target_id:'first',qr_source:'sample'}]);
  assert.equal(pending.length,1);
  gate.resolve(new Response(null,{status:204}));
  await Promise.all(pending);
});
