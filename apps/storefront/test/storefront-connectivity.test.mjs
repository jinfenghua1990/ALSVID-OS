import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkConnectivity } from '../../../scripts/check-storefront-connectivity.mjs';

test('checker separates unknown stock from optional announcement', async () => {
  const item = { slug: 'bike', productId: '100001', title: 'ALSVID bike', kind: 'vehicle', images: [{ url: '/api/catalog/products/100001/images/test' }], prices: [] };
  const response = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  const fetcher = async url => {
    const u = new URL(url), p = u.pathname;
    if (p === '/api/health') return response({ ok: true, database: 'connected', storage: 'postgres' });
    if (p === '/api/project-hub') return response({}, 404);
    if (p === '/api/cms/pages/public') {
      const page = u.searchParams.get('path'); if (page === '/') return response({ blocks: [{}] });
      const kind = page.split('/').pop(); return kind === 'announcement' ? response({}, 404) : response({ siteShell: { kind } });
    }
    if (p === '/api/catalog/products') return response({ items: [item], hasMore: false });
    if (p.endsWith('/offers')) return response([{ sku: 'A1-ULT-GRY-EUR', currency: 'EUR', unitPrice: '1000' }]);
    if (p.endsWith('/availability')) return response({ available: null });
    if (p.includes('/images/')) return new Response('image', { headers: { 'content-type': 'image/png' } });
    if (p === '/api/catalog/products/bike') return response(item);
    return new Response('<html lang="' + p.split('/')[1] + '">ALSVID</html>', { headers: { 'content-type': 'text/html' } });
  };
  const r = await checkConnectivity({ admin: 'https://admin.example.com', site: 'https://www.example.com', expectedVehicles: 1, fetcher });
  assert.equal(r.failed, 3); assert.equal(r.warnings, 3); assert.ok(r.results.filter(x => x.status === 'FAIL').every(x => x.name.endsWith('inventory')));
});
