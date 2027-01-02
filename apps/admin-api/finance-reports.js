'use strict';
/**
 * 财务软提醒 + 报表（一人+AI辅助审核）：只读聚合、异常标红、期间软锁提醒。
 * 不做严格双审硬锁：一人全程经办只标黄提醒；已锁期间登记只提醒不拦截（硬锁待迁移窗口）。
 * 金额按币种分列，绝不跨币种相加。
 */
const { createPool } = require('./db-pool');
const { isUuidv7 } = require('./uuidv7');

// 单据税额分来源展示，不能将销项与供应商税额相加作为应纳 VAT。
// 未明确税务归属的借项/其他单据单列，不推断抵扣资格、税务辖区或免税原因。
// 保留 net/tax/docs 原字段兼容旧调用者；仅为单据合计，不用于申报。
const TAX_SUMMARY_SQL = `WITH classified AS (
  SELECT to_char(d.issue_date,'YYYY-MM') AS month, d.currency, d.id,
    CASE WHEN d.document_type IN ('CUSTOMER_INVOICE','CUSTOMER_CREDIT_NOTE') THEN 'SALE'
         WHEN d.document_type IN ('SUPPLIER_INVOICE','SUPPLIER_CREDIT_NOTE') THEN 'PURCHASE'
         ELSE 'OTHER' END AS side,
    CASE WHEN d.document_type IN ('CUSTOMER_CREDIT_NOTE','SUPPLIER_CREDIT_NOTE') THEN -l.net_amount ELSE l.net_amount END AS net,
    CASE WHEN d.document_type IN ('CUSTOMER_CREDIT_NOTE','SUPPLIER_CREDIT_NOTE') THEN -l.tax_amount ELSE l.tax_amount END AS tax
  FROM finance_documents d JOIN finance_document_lines l ON l.document_id=d.id
  WHERE d.status='POSTED'
)
SELECT month, currency, sum(net)::text AS net, sum(tax)::text AS tax, count(DISTINCT id)::int AS docs,
  coalesce(sum(net) FILTER (WHERE side='SALE'),0)::text AS "salesNet",
  coalesce(sum(tax) FILTER (WHERE side='SALE'),0)::text AS "salesTax",
  count(DISTINCT id) FILTER (WHERE side='SALE')::int AS "salesDocs",
  coalesce(sum(net) FILTER (WHERE side='PURCHASE'),0)::text AS "purchaseNet",
  coalesce(sum(tax) FILTER (WHERE side='PURCHASE'),0)::text AS "purchaseTax",
  count(DISTINCT id) FILTER (WHERE side='PURCHASE')::int AS "purchaseDocs",
  coalesce(sum(net) FILTER (WHERE side='OTHER'),0)::text AS "otherNet",
  coalesce(sum(tax) FILTER (WHERE side='OTHER'),0)::text AS "otherTax",
  count(DISTINCT id) FILTER (WHERE side='OTHER')::int AS "otherDocs"
FROM classified GROUP BY month,currency ORDER BY month DESC,currency`;


function toCsv(rows, columns) {
  // 公式注入防护：以 = + - @ 开头的文本在 Excel 里会被当公式执行，前置单引号中和。
  const esc = v => { const t = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; };
  return [columns.map(c => esc(c[1])).join(','), ...rows.map(r => columns.map(c => esc(r[c[0]])).join(','))].join('\n');
}

function createFinanceReports(url, governance) {
  const pool = createPool(url, { max: 4, connectionTimeoutMillis: 15000 });
  const q = async (sql, params) => { try { return (await pool.query(sql, params)).rows; } catch (_) { return null; } };

  async function report() {
    const [cashflow, tax, unallocated, overdue, staleDrafts, duplicates, solo, balances] = await Promise.all([
      q(`SELECT to_char(value_date,'YYYY-MM') AS month, currency, direction, sum(amount)::text AS amount, count(*)::int AS n
         FROM finance_v_payments WHERE allocation_status<>'REVERSED' GROUP BY 1,2,3 ORDER BY 1 DESC,2,3`),
      q(TAX_SUMMARY_SQL),
      q(`SELECT p.id, p.payment_number, p.direction, p.currency, p.unallocated_amount::text AS amount, p.value_date::text AS "valueDate", pa.display_name AS partner
         FROM finance_v_payments p LEFT JOIN partners pa ON pa.id=p.partner_id
         WHERE p.allocation_status IN ('UNALLOCATED','PARTIAL') AND p.unallocated_amount>0 ORDER BY p.value_date LIMIT 50`),
      q(`SELECT o.id, o.obligation_number, o.direction, o.currency, o.outstanding_amount::text AS amount, o.due_date::text AS "dueDate",
                (CURRENT_DATE-o.due_date)::int AS "overdueDays", p.display_name AS partner
         FROM finance_v_obligations o JOIN partners p ON p.id=o.partner_id
         WHERE o.settlement_status<>'VOID' AND o.outstanding_amount>0 AND o.due_date<CURRENT_DATE ORDER BY o.due_date LIMIT 50`),
      q(`SELECT id, document_number, currency, total_amount::text AS amount, created_at AS "createdAt"
         FROM finance_documents WHERE status='DRAFT' AND created_at<now()-interval '7 days' ORDER BY created_at LIMIT 50`),
      q(`SELECT external_reference AS ref, currency, amount::text AS amount, count(*)::int AS n
         FROM finance_payments WHERE external_reference IS NOT NULL AND external_reference<>''
         GROUP BY 1,2,3 HAVING count(*)>1 LIMIT 50`),
      q(`SELECT id, document_number, currency, total_amount::text AS amount
         FROM finance_documents WHERE status='POSTED' AND created_by IS NOT NULL
           AND created_by=verified_by AND created_by=posted_by ORDER BY posted_at DESC LIMIT 20`),
      q(`SELECT b.currency, b.direction, sum(b.outstanding_amount)::text AS outstanding, count(*)::int AS partners
         FROM finance_v_partner_balances b GROUP BY 1,2 ORDER BY 1,2`),
    ]);
    // 读取失败的区块如实标记，绝不显示为「暂无/无异常」；异常计数另查 count(*) 不受明细 LIMIT 截断
    const sections = { cashflow, tax, unallocated, overdue, staleDrafts, duplicates, solo, balances };
    const errors = Object.entries(sections).filter(([, v]) => v === null).map(([k]) => k);
    const countOf = async (sql) => { const rows = await q(sql); return rows ? Number(rows[0]?.n || 0) : null; };
    const [cOverdue, cUnallocated, cDuplicates, cStale, cSolo] = await Promise.all([
      countOf(`SELECT count(*)::int AS n FROM finance_v_obligations WHERE settlement_status<>'VOID' AND outstanding_amount>0 AND due_date<CURRENT_DATE`),
      countOf(`SELECT count(*)::int AS n FROM finance_v_payments WHERE allocation_status IN ('UNALLOCATED','PARTIAL') AND unallocated_amount>0`),
      countOf(`SELECT count(*)::int AS n FROM (SELECT 1 FROM finance_payments WHERE external_reference IS NOT NULL AND external_reference<>'' GROUP BY external_reference,currency,amount HAVING count(*)>1) d`),
      countOf(`SELECT count(*)::int AS n FROM finance_documents WHERE status='DRAFT' AND created_at<now()-interval '7 days'`),
      countOf(`SELECT count(*)::int AS n FROM finance_documents WHERE status='POSTED' AND created_by IS NOT NULL AND created_by=verified_by AND created_by=posted_by`),
    ]);
    const anomalies = [];
    const push = (key, level, title, count) => { if (count) anomalies.push({ key, level, title, count, target: ['finance', 'finance'] }); };
    push('fin-overdue', 'red', '应收/应付已逾期未结', cOverdue);
    push('fin-unallocated', 'amber', '收付款未分配核销', cUnallocated);
    push('fin-duplicate-ref', 'red', '外部流水号重复（疑似重复登记）', cDuplicates);
    push('fin-stale-draft', 'amber', '财务单据草稿超 7 天未核验', cStale);
    push('fin-solo', 'amber', '单据一人全程经办（AI提醒，非硬锁）', cSolo);
    if (errors.length) anomalies.push({ key: 'fin-read-error', level: 'red', title: '财务报表部分数据读取失败（' + errors.join('、') + '），勿据此判断无异常', count: errors.length, target: ['finance', 'finance'] });
    let lockedPeriods = [];
    if (governance) { try { lockedPeriods = await governance.lockedPeriods(); } catch (_) { lockedPeriods = []; } }
    return { cashflow, tax, unallocated, overdue, staleDrafts, duplicates, solo, balances, anomalies, errors, lockedPeriods, detailLimits: { unallocated: 50, overdue: 50, staleDrafts: 50, duplicates: 50, solo: 20 }, generatedAt: new Date().toISOString() };
  }

  async function statement(partnerId) {
    const rows = await q(`SELECT o.obligation_number AS number, o.direction, o.currency, o.original_amount::text AS original,
        o.allocated_amount::text AS allocated, o.outstanding_amount::text AS outstanding, o.due_date::text AS "dueDate", o.settlement_status AS status
      FROM finance_v_obligations o WHERE o.partner_id=$1 ORDER BY o.created_at`, [partnerId]);
    return rows;
  }

  async function cashflowFull() {
    // CSV 专用：按月聚合无 LIMIT（行数天然有界），失败返回 null 让路由报错，绝不静默导出空表。
    return q(`SELECT to_char(value_date,'YYYY-MM') AS month, currency, direction, sum(amount)::text AS amount, count(*)::int AS n
       FROM finance_v_payments WHERE allocation_status<>'REVERSED' GROUP BY 1,2,3 ORDER BY 1 DESC,2,3`);
  }

  return { report, statement, cashflowFull };
}

function registerFinanceReportRoutes(app, store, governance) {
  const guard = (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (req.user?.role !== 'admin') { reply.code(403).send({ error: '仅管理员可查看财务报表' }); return false; }
    if (!store) { reply.code(503).send({ error: '财务报表服务不可用' }); return false; }
    return true;
  };
  app.get('/api/finance/reports', async (req, reply) => {
    if (!guard(req, reply)) return;
    try { return { data: await store.report() }; } catch (_) { return reply.code(500).send({ error: '财务报表读取失败' }); }
  });
  app.get('/api/finance/reports/cashflow.csv', async (req, reply) => {
    if (!guard(req, reply)) return;
    const rows = await store.cashflowFull();
    if (rows === null) return reply.code(500).send({ error: '现金流读取失败，未导出' });
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', 'attachment; filename="alsvid-cashflow.csv"');
    return '\uFEFF' + toCsv(rows, [['month', '月份'], ['currency', '币种'], ['direction', '方向'], ['amount', '金额'], ['n', '笔数']]);
  });
  app.get('/api/finance/statement/:partnerId', async (req, reply) => {
    if (!guard(req, reply)) return;
    if (!isUuidv7(String(req.params.partnerId).toLowerCase())) return reply.code(400).send({ error: '合作方编号无效' });
    const rows = await store.statement(req.params.partnerId);
    if (rows === null) return reply.code(500).send({ error: '对账单读取失败' });
    return { data: rows };
  });
  // 期间软锁：只提醒不硬拦（登记时前端标红提示，用户拍板）
  app.post('/api/finance/periods/:period/lock', async (req, reply) => {
    if (!guard(req, reply)) return;
    if (!governance) return reply.code(503).send({ error: '期间服务不可用' });
    try { return { data: await governance.setPeriodLock(req.user.username, req.params.period, true, req.body?.reason) }; }
    catch (e) { return reply.code(e.statusCode || 500).send({ error: e.statusCode ? e.message : '锁定失败' }); }
  });
  app.post('/api/finance/periods/:period/unlock', async (req, reply) => {
    if (!guard(req, reply)) return;
    if (!governance) return reply.code(503).send({ error: '期间服务不可用' });
    try { return { data: await governance.setPeriodLock(req.user.username, req.params.period, false, req.body?.reason) }; }
    catch (e) { return reply.code(e.statusCode || 500).send({ error: e.statusCode ? e.message : '解锁失败' }); }
  });
}

module.exports = { createFinanceReports, registerFinanceReportRoutes, toCsv, TAX_SUMMARY_SQL };
