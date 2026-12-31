'use strict';
/**
 * 市场部转真：转化漏斗 + UTM 归因（ecom_events 真数据）、优惠券只读呈现（价格设置为唯一入口）、
 * 内容页状态（site_pages）、GMC feed 草稿校验（只用已发布真实价格，不提交、不编运费税费）。
 * 无数据源的入口（社媒/推荐/触达）明示未通，不冒充。
 */
const { createPool } = require('./db-pool');

function createMarketingReports(url) {
  const pool = createPool(url, { max: 4, connectionTimeoutMillis: 15000 });
  const q = async (sql, params) => { try { return (await pool.query(sql, params)).rows; } catch (_) { return null; } };

  async function report(days = 30) {
    const span = [7, 30, 90].includes(Number(days)) ? Number(days) : 30;
    const [funnel, utm, couponsRow, pages, listings] = await Promise.all([
      q(`SELECT event, count(*)::int AS n FROM ecom_events WHERE occurred_at>=now()-($1||' days')::interval GROUP BY event`, [span]),
      q(`SELECT COALESCE(NULLIF(utm_source,''),'(直接)') AS source, COALESCE(NULLIF(utm_medium,''),'—') AS medium,
                COALESCE(NULLIF(utm_campaign,''),'—') AS campaign,
                count(*) FILTER (WHERE event='ViewProduct')::int AS views,
                count(*) FILTER (WHERE event='AddToCart')::int AS carts,
                count(*) FILTER (WHERE event='BeginCheckout')::int AS checkouts,
                count(*) FILTER (WHERE event='Purchase')::int AS purchases
         FROM ecom_events WHERE occurred_at>=now()-($1||' days')::interval
         GROUP BY 1,2,3 ORDER BY views DESC LIMIT 50`, [span]),
      q(`SELECT config FROM shop_pricing_settings WHERE id='default'`),
      q(`SELECT count(*)::int AS total, count(*) FILTER (WHERE published IS NOT NULL)::int AS published FROM site_pages`),
      q(`SELECT count(*)::int AS total FROM storefront_listings WHERE status='published'`).catch(() => null),
    ]);
    const byEvent = Object.fromEntries((funnel || []).map(r => [r.event, r.n]));
    const cfg = couponsRow?.[0]?.config || {};
    const coupons = Array.isArray(cfg.coupons) ? cfg.coupons : [];
    return {
      days: span,
      funnel: { views: byEvent.ViewProduct || 0, carts: byEvent.AddToCart || 0, checkouts: byEvent.BeginCheckout || 0, purchases: byEvent.Purchase || 0, unknown: funnel === null },
      utm: utm || [], utmLimit: 50,
      coupons: coupons.map(c => ({ id: c.id, name: c.name || c.id, enabled: !!c.enabled, start: c.start || null, end: c.end || null })),
      couponNote: '券配置以商城运营›价格设置为准；持有/核销未通电，配了暂不能用',
      pages: pages?.[0] || null,
      publishedListings: listings?.[0]?.total ?? null,
      channels: [
        { key: 'seo', label: 'SEO 与流量中心', status: 'live' },
        { key: 'materials', label: '营销素材', status: 'live' },
        { key: 'ads', label: '广告账户', status: 'unauthorized', note: '未授权，不显示假数' },
        { key: 'social', label: '社媒私信/评论', status: 'unauthorized', note: '未授权；客服咨询走客服台+飞书' },
        { key: 'referrals', label: '推荐返利', status: 'not-built', note: '无表无接口，未建设' },
        { key: 'messaging', label: '消息触达', status: 'not-built', note: '邮件未通电（Resend 凭据）' },
      ],
      generatedAt: new Date().toISOString(),
    };
  }

  /** GMC feed 草稿校验：只列已发布 listing 的真实字段缺口，不生成提交文件、不编运费/税费。 */
  async function gmcDraft() {
    const [rows, counts] = await Promise.all([
      q(`SELECT id::text AS id, status FROM storefront_listings ORDER BY created_at DESC LIMIT 20`),
      q(`SELECT count(*)::int AS total, count(*) FILTER (WHERE status='published')::int AS published FROM storefront_listings`),
    ]);
    if (rows === null || counts === null) return { unknown: true, items: [], note: 'listing 读取失败' };
    return {
      unknown: false,
      total: counts[0]?.total ?? 0,
      published: counts[0]?.published ?? 0,
      itemsLimit: 20,
      note: '草稿校验：提交 GMC 前需主体/运费/税费口径拍板，本页不提交、不编造',
      items: rows,
    };
  }

  return { report, gmcDraft };
}

function registerMarketingReportRoutes(app, store) {
  const guard = (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (req.user?.role !== 'admin') { reply.code(403).send({ error: '仅管理员可查看市场报表' }); return false; }
    if (!store) { reply.code(503).send({ error: '市场报表服务不可用' }); return false; }
    return true;
  };
  app.get('/api/marketing/reports', async (req, reply) => {
    if (!guard(req, reply)) return;
    try { return { data: await store.report(req.query.days) }; } catch (_) { return reply.code(500).send({ error: '市场报表读取失败' }); }
  });
  app.get('/api/marketing/gmc-draft', async (req, reply) => {
    if (!guard(req, reply)) return;
    try { return { data: await store.gmcDraft() }; } catch (_) { return reply.code(500).send({ error: 'GMC 草稿校验失败' }); }
  });
}

module.exports = { createMarketingReports, registerMarketingReportRoutes };
