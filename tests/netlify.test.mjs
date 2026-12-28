import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import routes from '../netlify/edge-functions/routes.ts';

const config = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
const pattern = new RegExp(JSON.parse(config.match(/^  pattern = (.*)$/m)[1]));
const ctx = { next: () => new Response('SPA'), waitUntil: () => {} };

test('Netlify routes aliases before the SPA without capturing assets or app pages', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push([url.pathname, JSON.parse(init.body)]);
    return Response.json([{ link_id:'id', status:'active', destination:'https://example.org/' }]);
  });
  for (const path of ['/plans','/app','/sign-in','/help','/privacy','/terms','/report']) {
    assert.equal(await (await routes(new Request('https://site.test'+path),ctx)).text(), 'SPA');
  }
  for (const path of ['/','/assets/main.js','/brand/logo.png','/auth/callback','/app/teams','/tools/qr-generator']) {
    assert.equal(pattern.test(path),false);
  }
  const health = await routes(new Request('https://site.test/api/v1/health'),ctx);
  assert.equal((await health.json()).configured,true);
  assert.equal(calls.length,0);
  for (const path of ['/Ab-c_3','/r/Ab-c_3/']) {
    assert.ok(pattern.test(path));
    const response = await routes(new Request('https://site.test'+path+'?qr=demo',{method:'HEAD'}),ctx);
    assert.equal(response.status,302);
    assert.deepEqual(calls.pop(),['/rest/v1/rpc/miyo_lookup',{short_code:'Ab-c_3',qr_source:'demo'}]);
  }
});
