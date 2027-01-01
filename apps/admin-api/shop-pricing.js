'use strict';

const { createPool } = require('./db-pool');
const { currentActor } = require('./audit-context');

const DEFAULT_CONFIG = {
  fx: '7.80',
  calculator: { retail: '', wholesale: '', cost: '', discount: '90' },
  coupons: [],
  newcomer: { enabled: true, discountAmount: '', couponId: '', validDays: '30' },
};

function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

function isSchemaMissing(error) {
  return Boolean(error) && (error.code === '42P01' || error.code === '3F000');
}

function cleanDecimal(value, maxDecimals = 2) {
  const str = String(value ?? '').trim();
  if (!str) return '';
  if (!new RegExp(`^\\d{1,9}(?:\\.\\d{1,${maxDecimals}})?$`).test(str)) fail('金额或汇率数字格式无效');
  return str;
}

function cleanDate(value) {
  const str = String(value ?? '').trim();
  if (!str) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str) || Number.isNaN(Date.parse(str + 'T00:00:00Z')) || new Date(str + 'T00:00:00Z').toISOString().slice(0, 10) !== str) fail('日期无效，须为真实日期 YYYY-MM-DD');
  return str;
}

function normalizeConfig(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('价格配置格式无效');
  const calcIn = input.calculator && typeof input.calculator === 'object' ? input.calculator : {};
  const couponsIn = Array.isArray(input.coupons) ? input.coupons : [];
  if (couponsIn.length > 100) fail('优惠券数量超出上限（最多 100 条）');
  const newcomerIn = input.newcomer && typeof input.newcomer === 'object' ? input.newcomer : {};

  const coupons = couponsIn.map((row, idx) => {
    if (!row || typeof row !== 'object') fail(`第 ${idx + 1} 张优惠券格式无效`);
    const id = String(row.id || `c-${idx + 1}`).trim().slice(0, 80);
    const name = String(row.name || '').trim().slice(0, 120);
    const type = row.type === 'percent' ? 'percent' : 'amount';
    const value = cleanDecimal(row.value, 2);
    const threshold = cleanDecimal(row.threshold ?? '', 2);
    const start = cleanDate(row.start ?? '');
    const end = cleanDate(row.end ?? '');
    if (!name || !value || Number(value) <= 0) fail(`优惠券「${name || idx + 1}」名称或额度无效`);
    if (type === 'percent' && Number(value) >= 10) fail(`折扣券「${name}」折扣需在 0-9.9 之间`);
    if (start && end && start > end) fail(`优惠券「${name}」开始日期不能晚于结束日期`);
    if (type === 'amount' && threshold && Number(value) > Number(threshold)) fail(`满减券「${name}」额度不能大于使用门槛`);
    return { id, name, type, value, threshold, start, end, enabled: row.enabled !== false };
  });

  const fx = cleanDecimal(input.fx ?? DEFAULT_CONFIG.fx, 4) || DEFAULT_CONFIG.fx;
  if (Number(fx) <= 0) fail('欧元汇率必须大于 0');

  const discountRaw = cleanDecimal(calcIn.discount ?? DEFAULT_CONFIG.calculator.discount, 2) || '90';
  if (Number(discountRaw) <= 0 || Number(discountRaw) > 100) fail('预售折扣率必须在 0-100 之间');

  const couponIds = new Set(coupons.map(c => c.id));
  if (couponIds.size !== coupons.length) fail('优惠券编号重复，请为每张券设置唯一编号');
  const newcomerCouponId = String(newcomerIn.couponId || '').trim();

  return {
    fx,
    calculator: {
      retail: cleanDecimal(calcIn.retail ?? '', 2),
      wholesale: cleanDecimal(calcIn.wholesale ?? '', 2),
      cost: cleanDecimal(calcIn.cost ?? '', 2),
      discount: discountRaw,
    },
    coupons,
    newcomer: {
      enabled: newcomerIn.enabled !== false,
      discountAmount: (() => { const v = cleanDecimal(newcomerIn.discountAmount ?? '', 2); if (v && Number(v) > 100000) fail('新人立减金额超出合理上限'); return v; })(),
      couponId: couponIds.has(newcomerCouponId) ? newcomerCouponId : '',
      validDays: (() => { const days = Number(String(newcomerIn.validDays ?? '30').replace(/[^\d]/g, '').slice(0, 3) || '30'); if (!Number.isSafeInteger(days) || days < 1 || days > 365) fail('新人券有效天数须为 1–365'); return String(days); })(),
    },
  };
}

function createShopPricingStore(url) {
  let pool = typeof url === 'string' ? createPool(url, { max: 2, connectionTimeoutMillis: 10000 }) : url;

  return {
    async get() {
      try {
        const row = (await pool.query("SELECT config, revision, updated_by AS \"updatedBy\", updated_at AS \"updatedAt\" FROM shop_pricing_settings WHERE id='default'")).rows[0];
        return {
          schemaReady: true,
          revision: row ? row.revision : 0,
          config: row ? { ...DEFAULT_CONFIG, ...row.config } : structuredClone(DEFAULT_CONFIG),
          updatedBy: row?.updatedBy || null,
          updatedAt: row?.updatedAt || null,
        };
      } catch (error) {
        if (isSchemaMissing(error)) {
          return { schemaReady: false, revision: 0, config: structuredClone(DEFAULT_CONFIG) };
        }
        throw error;
      }
    },

    async save(input = {}) {
      const clean = normalizeConfig(input.config ?? input);
      const expected = input.revision;
      const actor = currentActor();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const prior = (await client.query("SELECT config, revision FROM shop_pricing_settings WHERE id='default' FOR UPDATE")).rows[0];
        if (!Number.isSafeInteger(Number(expected)) || expected === undefined || expected === null || (prior?.revision ?? 0) !== Number(expected)) {
          fail('价格设置已被其他账号更新，请刷新后重试', 409);
        }
        const nextRevision = (prior?.revision ?? 0) + 1;
        const row = (await client.query(
          `INSERT INTO shop_pricing_settings(id, config, revision, updated_by, updated_at)
           VALUES('default', $1, $2, $3, now())
           ON CONFLICT (id) DO UPDATE SET config=$1, revision=shop_pricing_settings.revision+1, updated_by=$3, updated_at=now()
           RETURNING config, revision, updated_by AS "updatedBy", updated_at AS "updatedAt"`,
          [JSON.stringify(clean), nextRevision, actor],
        )).rows[0];
        await client.query(
          'INSERT INTO audit_log(actor, action, target, before_json, after_json) VALUES($1,$2,$3,$4,$5)',
          [actor, 'shop.pricing.save', 'shop-pricing/default', prior ? JSON.stringify(prior.config) : null, JSON.stringify(clean)],
        );
        await client.query('COMMIT');
        return { schemaReady: true, ...row };
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        if (isSchemaMissing(error)) fail('价格配置数据库表（迁移 201）尚未应用，请执行迁移后重试', 503);
        throw error;
      } finally {
        client.release();
      }
    },

    async publicBenefits(today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date())) {
      const data = await this.get();
      const cfg = data.config || DEFAULT_CONFIG;
      const activeCoupons = (cfg.coupons || []).filter(c => c.enabled && (!c.start || c.start <= today) && (!c.end || c.end >= today))
        .map(({ id, name, type, value, threshold, start, end }) => ({ id, name, type, value, threshold, start, end }));
      const newcomerCoupon = cfg.newcomer?.couponId ? activeCoupons.find(c => c.id === cfg.newcomer.couponId) || null : null;
      return {
        schemaReady: data.schemaReady,
        newcomer: cfg.newcomer?.enabled
          ? { enabled: true, discountAmount: cfg.newcomer.discountAmount || null, validDays: Number(cfg.newcomer.validDays || 30), coupon: newcomerCoupon }
          : { enabled: false, discountAmount: null, validDays: 0, coupon: null },
        coupons: activeCoupons,
      };
    },

    close: () => typeof pool.end === 'function' ? pool.end() : Promise.resolve(),
  };
}

function registerShopPricingRoutes(app, store) {
  app.get('/api/shop/pricing', async (req, reply) => {
    if (!['admin', 'viewer'].includes(req.user?.role)) return reply.code(403).send({ error: '没有访问权限' });
    if (!store) return reply.code(503).send({ error: '价格配置服务不可用' });
    try { return await store.get(); }
    catch (error) { return reply.code(error.statusCode || 500).send({ error: error.statusCode ? error.message : '价格配置读取失败' }); }
  });
  app.put('/api/shop/pricing', async (req, reply) => {
    if (req.user?.role !== 'admin') return reply.code(403).send({ error: '仅管理员可修改价格设置' });
    if (!store) return reply.code(503).send({ error: '价格配置服务不可用' });
    try { return await store.save(req.body || {}); }
    catch (error) { return reply.code(error.statusCode || 500).send({ error: error.statusCode ? error.message : '价格配置保存失败' }); }
  });
  app.get('/api/public/shop/benefits', { config: { publicCatalog: true } }, async (req, reply) => {
    if (!store) return reply.code(503).send({ error: '优惠服务暂不可用' });
    // 读取失败不能伪装成「无优惠」：回 503 并记日志，商城可降级提示
    try { return await store.publicBenefits(); }
    catch (error) { req.log.error({ err: error }, 'public benefits failed'); return reply.code(503).send({ error: '优惠服务暂不可用' }); }
  });
}

module.exports = { DEFAULT_CONFIG, normalizeConfig, createShopPricingStore, registerShopPricingRoutes };
