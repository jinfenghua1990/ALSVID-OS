// Read-only connectivity audit; never sends credentials or writes.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

function origin(value) {
  const u = new URL(value);
  if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || u.pathname !== '/' || u.search || u.hash) throw Error('Expected HTTP(S) origin');
  if (u.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) throw Error('Non-loopback origins require HTTPS');
  return u.origin;
}
const listKey = items => items.map(i => [i.slug, i.productId, i.title, i.kind]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
const offersKey = items => items.map(i => [i.sku, i.spec, i.color, i.currency, String(i.unitPrice), i.referencePrice ?? null]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

export async function checkConnectivity({ admin, site, expectedVehicles = 4, fetcher = fetch }) {
  admin = origin(admin); site = origin(site);
  assert.notEqual(admin, site, 'Admin and storefront origins must be distinct');
  assert.ok(Number.isSafeInteger(expectedVehicles) && expectedVehicles > 0 && expectedVehicles <= 100);
  const results = [];
  async function check(name, fn, optional = false) {
    try { await fn(); results.push({ name, status: 'PASS' }); }
    catch (e) { results.push({ name, status: optional ? 'WARN' : 'FAIL', reason: String(e.message).slice(0, 250) }); }
  }
  async function request(base, path, type = 'json', expected = 200) {
    const res = await fetcher(base + path, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(12000), headers: { accept: type === 'json' ? 'application/json' : type === 'html' ? 'text/html' : 'image/*' } });
    if (res.status !== expected) { await res.body?.cancel(); throw Error(path + ' HTTP ' + res.status); }
    if (expected !== 200) { await res.body?.cancel(); return true; }
    const ct = res.headers.get('content-type') || '';
    if (type === 'image') { await res.body?.cancel(); assert.match(ct, /^image\//i, 'Expected image content type'); return true; }
    assert.match(ct, type === 'json' ? /application\/json/i : /text\/html/i, path + ' unexpected content type');
    return type === 'json' ? res.json() : res.text();
  }
  async function pair(path, project = x => x) {
    const [a, b] = await Promise.all([request(admin, path), request(site, path)]);
    assert.deepEqual(project(a), project(b), path + ' payload mismatch');
    return a;
  }
  await check('Admin health / Postgres', async () => { const a = await request(admin, '/api/health'); assert.equal(a.ok, true); assert.equal(a.database, 'connected'); assert.equal(a.storage, 'postgres'); });
  await check('storefront rejects internal Project Hub', () => request(site, '/api/project-hub', 'json', 404));
  for (const lang of ['de', 'en', 'zh']) {
    const q = '?lang=' + lang;
    await check(lang + ' homepage HTML', async () => { const body = await request(site, '/' + lang, 'html'); assert.ok(body.includes('lang="' + lang + '"'), 'Wrong document language'); });
    await check(lang + ' catalog HTML', async () => { const body = await request(site, '/' + lang + '/e-bikes', 'html'); assert.ok(body.includes('ALSVID')); });
    await check(lang + ' published homepage CMS', async () => { const x = await pair('/api/cms/pages/public?locale=' + lang + '&path=%2F', v => ({ blocks: v.blocks, seo: v.seo })); assert.ok(Array.isArray(x.blocks) && x.blocks.length, 'Published homepage missing blocks'); });
    for (const kind of ['header', 'footer', 'announcement']) await check(lang + ' shell ' + kind, async () => { const x = await pair('/api/cms/pages/public?locale=' + lang + '&path=' + encodeURIComponent('/site-shell/' + kind), v => v.siteShell); assert.equal(x.siteShell?.kind, kind, 'Missing independently published shell configuration'); }, kind === 'announcement');
    let items = [];
    await check(lang + ' vehicle catalog', async () => {
      const all = [];
      for (let page = 1; page <= 5; page++) {
        const x = await pair('/api/catalog/products' + q + '&kind=vehicle&page=' + page, v => ({ items: listKey(v.items), hasMore: v.hasMore }));
        all.push(...x.items); if (!x.hasMore) { items = all; break; }
      }
      assert.ok(items.length, 'Empty or incomplete vehicle catalog');
      assert.equal(new Set(items.map(i => i.slug)).size, items.length, 'Duplicate slug');
      assert.equal(items.length, expectedVehicles, 'Unexpected number of vehicle listings');
    });
    for (const i of items) {
      const p = '/api/catalog/products/' + encodeURIComponent(i.slug);
      await check(lang + ' ' + i.slug + ' detail API', async () => {
        const x = await pair(p + q, v => ({ slug: v.slug, productId: v.productId, title: v.title, description: v.description, images: v.images, prices: v.prices, specifications: v.specifications, design: v.design, detailBlocks: v.detailBlocks }));
        assert.equal(x.productId, i.productId); assert.ok(x.title && x.slug);
      });
      let offers = [];
      await check(lang + ' ' + i.slug + ' SKU/EUR offers', async () => { offers = await pair(p + '/offers' + q, offersKey); assert.ok(offers.some(o => o.currency === 'EUR' && Number(o.unitPrice) > 0), 'No positive EUR offer'); assert.ok(offers.every(o => typeof o.sku === 'string' && o.sku), 'Missing SKU'); });
      await check(lang + ' ' + i.slug + ' inventory', async () => {
        const x = await pair(p + '/availability' + q, v => ({ available: v.available, items: (v.items || []).map(i => [i.sku, i.available]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))) }));
        assert.equal(typeof x.available, 'boolean', 'Inventory unknown'); assert.ok(Array.isArray(x.items), 'Missing SKU availability');
        if (offers.length) for (const o of offers.filter(o => o.currency === 'EUR')) assert.ok(x.items.some(v => v.sku === o.sku), 'No stock result for ' + o.sku);
      });
      await check(lang + ' ' + i.slug + ' detail HTML', async () => { const x = await request(site, '/' + lang + '/e-bikes/' + encodeURIComponent(i.slug), 'html'); assert.ok(x.includes('ALSVID')); });
      if (lang === 'de') await check(i.slug + ' gallery media', async () => {
        assert.ok(i.images?.length, 'No public gallery references');
        for (const image of i.images) {
          const path = image.url; assert.ok(typeof path === 'string' && path.startsWith('/api/') && !path.startsWith('//'), 'Expected same-origin published media path');
          await Promise.all([request(admin, path, 'image'), request(site, path, 'image')]);
        }
      });
    }
  }
  return { checkedAt: new Date().toISOString(), admin, site, results, passed: results.filter(r => r.status === 'PASS').length, failed: results.filter(r => r.status === 'FAIL').length, warnings: results.filter(r => r.status === 'WARN').length, scope: 'Read-only API and HTML checks; not browser visual, publish or rollback acceptance' };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = Object.fromEntries(process.argv.slice(2).map(x => { const m = x.match(/^--(admin|site|expected-vehicles)=(.+)$/); if (!m) throw Error('Use --admin=ORIGIN --site=ORIGIN [--expected-vehicles=4]'); return [m[1], m[2]]; }));
    if (!args.admin || !args.site) throw Error('Explicit --admin and --site required');
    const result = await checkConnectivity({ admin: args.admin, site: args.site, expectedVehicles: Number(args['expected-vehicles'] || 4) });
    console.log(JSON.stringify(result, null, 2)); process.exitCode = result.failed ? 1 : 0;
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
