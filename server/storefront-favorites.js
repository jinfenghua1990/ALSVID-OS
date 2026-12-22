'use strict';
const { createPool } = require('./db-pool');

function fail(message, statusCode = 400) { throw Object.assign(Error(message), { statusCode }); }

function createStorefrontFavorites(url) {
  const pool = createPool(url, { max: 2, connectionTimeoutMillis: 10000 });
  async function owner(c, userId) {
    const row = (await c.query("SELECT entity_uuid FROM app_users WHERE id=$1 AND role='owner' AND enabled FOR SHARE", [userId])).rows[0];
    if (!row) fail('车主账号不可用', 403);
    return row.entity_uuid;
  }
  return {
    async list(user, locale) {
      if (!['de', 'en', 'zh'].includes(locale)) fail('语言无效');
      const c = await pool.connect();
      try {
        const uid = await owner(c, user.id);
        return (await c.query(`SELECT p.id AS "productId",p.kind,l.slug,
          l.published->'languages'->$2->>'title' AS title,f.created_at AS "createdAt"
          FROM storefront_favorites f
          JOIN products p ON p.entity_uuid=f.product_uuid
          JOIN storefront_listings l ON l.product_uuid=p.entity_uuid AND l.channel='website'
            AND l.published IS NOT NULL AND l.published->'languages' ? $2
          WHERE f.owner_user_uuid=$1 AND p.status='启用'
          ORDER BY f.created_at DESC,p.id`, [uid, locale])).rows;
      } finally { c.release(); }
    },
    async add(user, productId) {
      if (typeof productId !== 'string' || !productId.trim() || productId.length > 160) fail('商品编号无效');
      const c = await pool.connect();
      try {
        const uid = await owner(c, user.id);
        const product = (await c.query(`SELECT p.entity_uuid FROM products p
          JOIN storefront_listings l ON l.product_uuid=p.entity_uuid AND l.channel='website'
            AND l.published IS NOT NULL
          WHERE p.id=$1 AND p.status='启用' LIMIT 1`, [productId.trim()])).rows[0];
        if (!product) fail('商品当前不可收藏', 404);
        await c.query('INSERT INTO storefront_favorites(owner_user_uuid,product_uuid) VALUES($1,$2) ON CONFLICT DO NOTHING', [uid, product.entity_uuid]);
        return { productId: productId.trim(), saved: true };
      } finally { c.release(); }
    },
    async remove(user, productId) {
      if (typeof productId !== 'string' || !productId.trim() || productId.length > 160) fail('商品编号无效');
      const c = await pool.connect();
      try {
        const uid = await owner(c, user.id);
        await c.query(`DELETE FROM storefront_favorites f USING products p
          WHERE f.product_uuid=p.entity_uuid AND f.owner_user_uuid=$1 AND p.id=$2`, [uid, productId.trim()]);
        return { productId: productId.trim(), saved: false };
      } finally { c.release(); }
    },
    close: () => pool.end(),
  };
}

function registerStorefrontFavoriteRoutes(app, store) {
  app.get('/api/portal/storefront/favorites', { config: { portalRoles: ['owner'] } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!store) return reply.code(503).send({ error: '收藏服务不可用' });
    try { return await store.list(req.user, String(req.query.locale || '')); }
    catch (error) { return reply.code(error.statusCode || 500).send({ error: error.statusCode ? error.message : '收藏读取失败' }); }
  });
  app.post('/api/portal/storefront/favorites', { config: { portalRoles: ['owner'] }, bodyLimit: 4096 }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!store) return reply.code(503).send({ error: '收藏服务不可用' });
    try { return await store.add(req.user, req.body?.productId); }
    catch (error) { return reply.code(error.statusCode || 500).send({ error: error.statusCode ? error.message : '收藏操作失败' }); }
  });
  app.delete('/api/portal/storefront/favorites/:productId', { config: { portalRoles: ['owner'] } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!store) return reply.code(503).send({ error: '收藏服务不可用' });
    try { return await store.remove(req.user, req.params.productId); }
    catch (error) { return reply.code(error.statusCode || 500).send({ error: error.statusCode ? error.message : '收藏操作失败' }); }
  });
}

module.exports = { createStorefrontFavorites, registerStorefrontFavoriteRoutes };
