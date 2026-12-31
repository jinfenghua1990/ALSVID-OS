'use strict';
/**
 * 经销补深（管理员侧聚合）：K01 六大待办聚合、当月采购额（分币种）、待付款汇总、
 * K07 对账单导出（收款/发票/退货只读汇总 CSV）、复购草稿数据（历史单行项目，供前端生成新申请）。
 * 不做子账号/等级/返利抵扣/税费预估（现行文档已取消）。
 */
const { createPool } = require('./db-pool');
const { toCsv } = require('./finance-reports');
const { isUuidv7 } = require('./uuidv7');

function createDealerExtras(url) {
  const pool = createPool(url, { max: 4, connectionTimeoutMillis: 15000 });
  const q = async (sql, params) => { try { return (await pool.query(sql, params)).rows; } catch (_) { return null; } };
  const amountExpr = `COALESCE((SELECT sum(i.quoted_unit_price*i.quantity) FROM dealer_order_items i WHERE i.order_id=o.id AND i.quoted_unit_price IS NOT NULL),0)`;
  const paidExpr = `COALESCE((SELECT sum(p.amount) FROM dealer_order_payments p WHERE p.order_id=o.id AND NOT EXISTS(SELECT 1 FROM dealer_order_payment_reversals x WHERE x.payment_id=p.id)),0)`;

  async function extras() {
    const [todos, month, unpaid, companies] = await Promise.all([
      q(`SELECT
          (SELECT count(*)::int FROM dealer_orders WHERE status='submitted') AS "pendingQuote",
          (SELECT count(*)::int FROM dealer_orders WHERE status='quoted') AS "pendingConfirm",
          (SELECT count(*)::int FROM dealer_orders WHERE status='accepted') AS "pendingAllocate",
          (SELECT count(*)::int FROM dealer_orders WHERE status='allocated') AS "pendingPayShip",
          (SELECT count(*)::int FROM dealer_orders WHERE status='shipped') AS "pendingDeliver",
          (SELECT count(*)::int FROM dealer_order_return_requests WHERE status='pending') AS "pendingReturns"`),
      q(`SELECT o.currency, sum(${amountExpr})::text AS amount, count(*)::int AS orders FROM dealer_orders o
         WHERE o.created_at>=date_trunc('month',now()) AND o.status NOT IN ('declined','rejected','cancelled') AND o.currency IS NOT NULL
         GROUP BY o.currency`),
      q(`SELECT o.currency, sum(${amountExpr}-${paidExpr})::text AS amount, count(*)::int AS orders FROM dealer_orders o
         WHERE o.status IN ('allocated','shipped','delivered') AND o.currency IS NOT NULL AND (${amountExpr}-${paidExpr})>0
         GROUP BY o.currency`),
      q(`SELECT c.id, c.name, count(DISTINCT o.id)::int AS orders FROM dealer_companies c
         LEFT JOIN dealer_company_memberships m ON m.company_id=c.id AND m.ended_at IS NULL
         LEFT JOIN dealer_orders o ON o.dealer_user_uuid=m.dealer_user_uuid
         GROUP BY c.id,c.name ORDER BY c.name`),
    ]);
    const errors = [['todos', todos], ['monthPurchase', month], ['unpaid', unpaid], ['companies', companies]].filter(([, v]) => v === null).map(([k]) => k);
    return { todos: todos?.[0] || null, monthPurchase: month || [], unpaid: unpaid || [], companies: companies || [], errors, generatedAt: new Date().toISOString() };
  }

  async function statement(companyId) {
    return q(`SELECT o.id::text AS "orderId", o.status, o.currency, (${amountExpr})::text AS amount, (${paidExpr})::text AS paid,
        (SELECT inv.invoice_number FROM dealer_order_invoices inv WHERE inv.order_id=o.id LIMIT 1) AS invoice,
        o.created_at AS "createdAt"
      FROM dealer_orders o
      JOIN dealer_company_memberships m ON m.dealer_user_uuid=o.dealer_user_uuid AND m.ended_at IS NULL
      WHERE m.company_id=$1 ORDER BY o.created_at DESC`, [companyId]);
  }

  /** 复购：取该经销商最近一单行项目，返回草稿数据（不直接建单，用户确认后走现有订货提交）。 */
  async function reorderDraft(companyId) {
    const rows = await q(`SELECT i.sku_code AS sku, i.quantity FROM dealer_order_items i
      JOIN dealer_orders o ON o.id=i.order_id
      JOIN dealer_company_memberships m ON m.dealer_user_uuid=o.dealer_user_uuid AND m.ended_at IS NULL
      WHERE m.company_id=$1 AND o.status NOT IN ('declined','rejected','cancelled')
        AND o.id=(SELECT o2.id FROM dealer_orders o2 JOIN dealer_company_memberships m2 ON m2.dealer_user_uuid=o2.dealer_user_uuid AND m2.ended_at IS NULL
                  WHERE m2.company_id=$1 AND o2.status NOT IN ('declined','rejected','cancelled') ORDER BY o2.created_at DESC LIMIT 1)`, [companyId]);
    return rows;
  }

  return { extras, statement, reorderDraft };
}

function registerDealerExtraRoutes(app, store) {
  const guard = (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (req.user?.role !== 'admin') { reply.code(403).send({ error: '仅管理员可查看经销聚合' }); return false; }
    if (!store) { reply.code(503).send({ error: '经销聚合服务不可用' }); return false; }
    return true;
  };
  app.get('/api/dealer/extras', async (req, reply) => {
    if (!guard(req, reply)) return;
    try { return { data: await store.extras() }; } catch (_) { return reply.code(500).send({ error: '经销聚合读取失败' }); }
  });
  app.get('/api/dealer/statement/:companyId.csv', async (req, reply) => {
    if (!guard(req, reply)) return;
    if (!isUuidv7(String(req.params.companyId).toLowerCase())) return reply.code(400).send({ error: '经销商编号无效' });
    const rows = await store.statement(req.params.companyId);
    if (rows === null) return reply.code(500).send({ error: '对账单读取失败' });
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', 'attachment; filename="alsvid-dealer-statement.csv"');
    return '\uFEFF' + toCsv(rows.map(r => ({ ...r, createdAt: String(r.createdAt).slice(0, 10) })),
      [['orderId', '订单'], ['status', '状态'], ['currency', '币种'], ['amount', '报价金额'], ['paid', '已收款'], ['invoice', '发票号'], ['createdAt', '日期']]);
  });
  app.get('/api/dealer/reorder-draft/:companyId', async (req, reply) => {
    if (!guard(req, reply)) return;
    if (!isUuidv7(String(req.params.companyId).toLowerCase())) return reply.code(400).send({ error: '经销商编号无效' });
    const rows = await store.reorderDraft(req.params.companyId);
    if (rows === null) return reply.code(500).send({ error: '复购草稿读取失败' });
    return { data: rows };
  });
}

module.exports = { createDealerExtras, registerDealerExtraRoutes };
