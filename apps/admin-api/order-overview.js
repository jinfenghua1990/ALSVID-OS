'use strict';
/**
 * 三条订单链统一呈现（第二阶段，只读聚合，不合并数据、不定主链）。
 * 口径：金额按链、按币种分列，绝不跨链跨币种相加（双记风险未裁决前总和即编造）；
 * 状态只做呈现归桶，原状态名保留；某链读取失败标 unknown，不显示假 0。
 * 一人运营总控台与统一订单台共用本接口。
 */
const { createPool } = require('./db-pool');

const BUCKETS = {
  storefront: {
    pending: ['submitted', 'quoted', 'accepted'],
    fulfilling: ['allocated', 'partially_paid', 'paid', 'partially_shipped', 'shipped'],
    done: ['delivered'],
    closed: ['declined', 'cancelled'],
  },
  dealer: {
    pending: ['submitted'],
    fulfilling: ['quoted', 'accepted', 'allocated', 'shipped'],
    done: ['delivered'],
    closed: ['declined', 'rejected', 'cancelled'],
  },
  sales: {
    pending: ['WAIT_WAREHOUSE_PICK', 'WAIT_PRODUCTION'],
    fulfilling: ['IN_PRODUCTION', 'READY_TO_SHIP', 'IN_TRANSIT'],
    done: ['DELIVERED', 'COMPLETED'],
    closed: ['CANCELLED'],
  },
};
const STATUS_LABEL = {
  submitted: '待报价', quoted: '待确认', accepted: '待配货', allocated: '待收款',
  partially_paid: '部分收款', paid: '待发货', partially_shipped: '部分发货',
  shipped: '已发货', delivered: '已签收', declined: '已拒绝', rejected: '已驳回', cancelled: '已取消',
  WAIT_WAREHOUSE_PICK: '待拣货', WAIT_PRODUCTION: '待生产', IN_PRODUCTION: '生产中',
  READY_TO_SHIP: '待出运', IN_TRANSIT: '在途', DELIVERED: '已交付', COMPLETED: '已完成', CANCELLED: '已取消',
};

// 待报价（submitted）从提交起就计入 AI 提醒：未超 3 天标黄提醒报价，超 3 天升级标红，
// 两档按时间切分不重复计数（复测异常：新询价待报价时 AI 显示「无异常」）。
const ANOMALY_CHECKS = [
  ['sf-pending-quote', 'amber', 'storefront', '商城询价待报价', `SELECT count(*)::int AS n FROM storefront_orders WHERE status='submitted' AND created_at >= now() - interval '3 days'`, ['mall', 'orders']],
  ['sf-stale-quote', 'red', 'storefront', '商城询价超 3 天未报价', `SELECT count(*)::int AS n FROM storefront_orders WHERE status='submitted' AND created_at < now() - interval '3 days'`, ['mall', 'orders']],
  ['sf-stale-ship', 'amber', 'storefront', '商城已收款超 3 天未发货', `SELECT count(*)::int AS n FROM storefront_orders WHERE status='paid' AND created_at < now() - interval '3 days'`, ['mall', 'orders']],
  ['sf-zero', 'red', 'storefront', '商城订单金额为 0', `SELECT count(*)::int AS n FROM storefront_orders WHERE subtotal_minor=0 AND status NOT IN ('declined','cancelled')`, ['mall', 'orders']],
  ['dl-pending-quote', 'amber', 'dealer', '经销订货待报价', `SELECT count(*)::int AS n FROM dealer_orders WHERE status='submitted' AND created_at >= now() - interval '3 days'`, ['b2b', 'dealerOrders']],
  ['dl-stale-quote', 'red', 'dealer', '经销订货超 3 天未报价', `SELECT count(*)::int AS n FROM dealer_orders WHERE status='submitted' AND created_at < now() - interval '3 days'`, ['b2b', 'dealerOrders']],
  ['dl-stale-deliver', 'amber', 'dealer', '经销已发货超 14 天未签收', `SELECT count(*)::int AS n FROM dealer_orders WHERE status='shipped' AND created_at < now() - interval '14 days'`, ['b2b', 'dealerOrders']],
  ['bs-stale', 'amber', 'sales', 'B2B 待生产/待拣货超 7 天', `SELECT count(*)::int AS n FROM sales_orders WHERE status IN ('WAIT_WAREHOUSE_PICK','WAIT_PRODUCTION') AND created_at < now() - interval '7 days'`, ['b2b-channels', 'sales']],
];

function bucketOf(chain, status) {
  const map = BUCKETS[chain] || {};
  for (const [bucket, statuses] of Object.entries(map)) if (statuses.includes(status)) return bucket;
  return 'other';
}

function summarizeChain(chain, statusRows, amountRows, recent) {
  const buckets = { pending: 0, fulfilling: 0, done: 0, closed: 0, other: 0 };
  const statuses = [];
  let total = 0;
  for (const row of statusRows) {
    const count = Number(row.count) || 0;
    total += count;
    buckets[bucketOf(chain, row.status)] += count;
    statuses.push({ status: row.status, label: STATUS_LABEL[row.status] || row.status, count });
  }
  return {
    chain, total, buckets, statuses,
    amounts: amountRows.map(row => ({ currency: row.currency || '—', amount: String(row.amount ?? '0'), orders: Number(row.orders) || 0 })),
    recent,
  };
}

function createOrderOverview(url) {
  const pool = createPool(url, { max: 4, connectionTimeoutMillis: 15000 });

  async function storefront() {
    const [statuses, amounts, recent] = await Promise.all([
      pool.query('SELECT status, count(*)::int AS count FROM storefront_orders GROUP BY status'),
      pool.query(`SELECT currency, (sum(subtotal_minor)::numeric/100)::text AS amount, count(*)::int AS orders
                  FROM storefront_orders WHERE status NOT IN ('declined','cancelled') GROUP BY currency`),
      pool.query(`SELECT o.id::text AS id, o.status, o.currency, (o.subtotal_minor::numeric/100)::text AS amount,
                         COALESCE(u.username, o.delivery->>'email', '') AS customer, o.created_at AS "createdAt"
                  FROM storefront_orders o LEFT JOIN app_users u ON u.entity_uuid=o.owner_user_uuid
                  ORDER BY o.created_at DESC LIMIT 8`),
    ]);
    return summarizeChain('storefront', statuses.rows, amounts.rows, recent.rows);
  }

  async function dealer() {
    const amountExpr = `COALESCE((SELECT sum(i.quoted_unit_price*i.quantity) FROM dealer_order_items i
                          WHERE i.order_id=o.id AND i.quoted_unit_price IS NOT NULL),0)`;
    const [statuses, amounts, recent] = await Promise.all([
      pool.query('SELECT status, count(*)::int AS count FROM dealer_orders GROUP BY status'),
      pool.query(`SELECT o.currency, sum(${amountExpr})::text AS amount, count(*)::int AS orders
                  FROM dealer_orders o WHERE o.status NOT IN ('declined','rejected','cancelled') AND o.currency IS NOT NULL
                  GROUP BY o.currency`),
      pool.query(`SELECT o.id::text AS id, o.status, o.currency, ${amountExpr}::text AS amount,
                         COALESCE(c.name, u.username, '') AS customer, o.created_at AS "createdAt"
                  FROM dealer_orders o
                  LEFT JOIN app_users u ON u.entity_uuid=o.dealer_user_uuid
                  LEFT JOIN dealer_company_memberships m ON m.dealer_user_uuid=o.dealer_user_uuid AND m.ended_at IS NULL
                  LEFT JOIN dealer_companies c ON c.id=m.company_id
                  ORDER BY o.created_at DESC LIMIT 8`),
    ]);
    return summarizeChain('dealer', statuses.rows, amounts.rows, recent.rows);
  }

  async function sales() {
    const [statuses, amounts, recent] = await Promise.all([
      pool.query('SELECT status, count(*)::int AS count FROM sales_orders GROUP BY status'),
      pool.query(`SELECT currency, sum(sale_amount)::text AS amount, count(*)::int AS orders
                  FROM sales_orders WHERE status<>'CANCELLED' GROUP BY currency`),
      pool.query(`SELECT id::text AS id, order_no AS number, status, currency, sale_amount::text AS amount,
                         customer_name AS customer, channel, created_at AS "createdAt"
                  FROM sales_orders ORDER BY created_at DESC LIMIT 8`),
    ]);
    return summarizeChain('sales', statuses.rows, amounts.rows, recent.rows);
  }

  // AI 辅助审核（规则引擎，一人拍板）：只标红/黄提醒，不锁单、不自动改状态。
  // 确认忽略写 audit_log，7 天内不再提醒同一异常键。
  async function anomalies() {
    const checks = ANOMALY_CHECKS;
    const acked = new Set();
    try {
      const rows = (await pool.query("SELECT target FROM audit_log WHERE action='ai.anomaly.ack' AND created_at > now() - interval '7 days'")).rows;
      for (const r of rows) acked.add(String(r.target).replace('ai-anomaly/', ''));
    } catch (_) { /* audit 不可读时不隐藏异常 */ }
    const out = [];
    for (const [key, level, chain, title, sql, target] of checks) {
      if (acked.has(key)) continue;
      try {
        const n = (await pool.query(sql)).rows[0]?.n || 0;
        if (n > 0) out.push({ key, level, chain, title, count: n, target });
      } catch (_) { out.push({ key, level: 'amber', chain, title: title + '（读取失败）', count: null, target }); }
    }
    return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'red' ? -1 : 1));
  }

  async function ack(actor, key) {
    if (!/^[a-z0-9-]{1,64}$/.test(String(key || ''))) throw Object.assign(new Error('异常键无效'), { statusCode: 400 });
    await pool.query('INSERT INTO audit_log(actor,action,target,after_json) VALUES($1,$2,$3,$4)',
      [actor, 'ai.anomaly.ack', `ai-anomaly/${key}`, JSON.stringify({ key })]);
    return { key, acked: true };
  }

  async function overview() {
    const chains = {};
    for (const [key, load] of [['storefront', storefront], ['dealer', dealer], ['sales', sales]]) {
      try { chains[key] = await load(); }
      catch (_) { chains[key] = { chain: key, unknown: true, total: null, buckets: null, statuses: [], amounts: [], recent: [] }; }
    }
    return { chains, anomalies: await anomalies(), generatedAt: new Date().toISOString() };
  }

  return { overview, anomalies, ack };
}

function registerOrderOverviewRoutes(app, store) {
  app.get('/api/orders/overview', async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (req.user?.role !== 'admin') return reply.code(403).send({ error: '仅管理员可查看统一订单台' });
    if (!store) return reply.code(503).send({ error: '订单总览服务不可用' });
    try { return { data: await store.overview() }; }
    catch (_) { return reply.code(500).send({ error: '订单总览读取失败' }); }
  });
  app.post('/api/orders/overview/ack', async (req, reply) => {
    if (req.user?.role !== 'admin') return reply.code(403).send({ error: '仅管理员可确认异常' });
    if (!store) return reply.code(503).send({ error: '订单总览服务不可用' });
    try { return { data: await store.ack(req.user.username, req.body?.key) }; }
    catch (e) { return reply.code(e.statusCode || 500).send({ error: e.statusCode ? e.message : '确认失败' }); }
  });
}

module.exports = { BUCKETS, STATUS_LABEL, ANOMALY_CHECKS, bucketOf, summarizeChain, createOrderOverview, registerOrderOverviewRoutes };
