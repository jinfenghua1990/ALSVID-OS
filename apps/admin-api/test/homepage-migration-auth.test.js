const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const Fastify = require('fastify');
const { handleHomepageMigration } = require('../homepage-migration');
const { signPreviewToken, verifyPreviewToken } = require('../layout-preview-token');

test('a session resolved by the actual auth service can enter the signed draft preview', async t => {
  const dbPath = require.resolve('../db-pool');
  require(dbPath);
  const original = require.cache[dbPath].exports;
  const token = 'a'.repeat(43);
  const tokenHash = createHash('sha256').update(token).digest('hex');
  require.cache[dbPath].exports = { createPool: () => ({ query: async (_sql, params) => ({ rows: params[0] === tokenHash ? [{ id: 'fixture', role: 'admin', username: 'fixture' }] : [] }), end: async () => {} }) };
  t.after(() => { require.cache[dbPath].exports = original; delete require.cache[require.resolve('../auth')]; });
  delete require.cache[require.resolve('../auth')];
  const auth = require('../auth').createAuth('fixture');
  const oldSecret = process.env.ALSVID_PREVIEW_SECRET;
  process.env.ALSVID_PREVIEW_SECRET = 'isolated-test-preview-secret-32-bytes';
  t.after(() => { if (oldSecret === undefined) delete process.env.ALSVID_PREVIEW_SECRET; else process.env.ALSVID_PREVIEW_SECRET = oldSecret; });
  const app = Fastify();
  t.after(() => app.close());
  app.setNotFoundHandler(async (req, reply) => {
    const session = String(req.headers.cookie || '').match(/(?:^|;\s*)alsvid_session=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1] || '';
    if (await handleHomepageMigration(req, reply, { origin: 'http://localhost:19091', getUser: () => auth.user(session), issueToken: signPreviewToken })) return reply;
    return reply.code(404).send();
  });
  assert.equal((await app.inject('/www/zh?draft=1')).statusCode, 403);
  assert.equal((await app.inject({ url: '/www/zh?draft=1', headers: { cookie: `alsvid_session=${'b'.repeat(43)}` } })).statusCode, 403);
  const response = await app.inject({ url: '/www/zh?draft=1', headers: { cookie: `alsvid_session=${token}` } });
  assert.equal(response.statusCode, 302);
  const target = new URL(response.headers.location);
  assert.deepEqual(verifyPreviewToken(target.searchParams.get('token')), { ok: true, locale: 'zh' });
});
