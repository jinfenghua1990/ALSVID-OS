import test from 'node:test';
import assert from 'node:assert/strict';
import { readPublishedResponse } from '../src/lib/published-response.ts';

test('published empty CMS document remains an authoritative publication', async () => {
  const page = { id: 'home', blocks: [] };
  assert.deepEqual(await readPublishedResponse(new Response(JSON.stringify(page))), page);
});
test('only actual absence permits migration fallback', async () => {
  for (const response of [new Response(null, { status: 404 }), new Response(null, { status: 204 }), new Response('null'), new Response('')]) {
    assert.equal(await readPublishedResponse(response), null);
  }
});
test('upstream errors cannot be mistaken for an unpublished document or product', async () => {
  for (const status of [401, 403, 429, 500, 502, 503]) {
    await assert.rejects(readPublishedResponse(new Response(null, { status })), new RegExp(String(status)));
  }
});
test('malformed upstream JSON is rejected rather than falling back', async () => {
  await assert.rejects(readPublishedResponse(new Response('<html>error</html>')), SyntaxError);
});
test('an HTML not-found page from an incorrectly routed API is an upstream error', async () => {
  const response = new Response('<html>Not found</html>', { status: 404, headers: { 'content-type': 'text/html' } });
  await assert.rejects(readPublishedResponse(response), /HTTP 404/);
});
