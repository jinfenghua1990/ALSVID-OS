'use strict';

// 模块台账 · 真实状态探测（框架 A 台账与入口收口）。
// 旧台账是纯静态常量，把线上支付标「已完成」、接入点写已不存在的 server/ 路径，
// 会误导运营判断。本模块每次请求实时探测：表是否存在、配置是否落库、数据量多少，
// 状态由证据推导；探测失败标 unknown，绝不显示虚构 0 或沿用旧结论。
// 状态口径：live 已通电（有配置/数据）/ ready 代码就绪未通电 / blocked 卡凭据或决策
//           framework 框架页（无业务表）/ legacy 孤儿遗留待裁决 / unknown 探测失败
const { paramCompleteness } = require('./master-data-params');

const DISTRIBUTOR_TABLES = [
  'distributor_companies', 'distributor_tier_pricing', 'distributor_orders',
  'distributor_order_items', 'distributor_fulfillments', 'distributor_rma',
];

function createModuleLedger({ query, env = process.env }) {
  if (typeof query !== 'function') throw new Error('module ledger requires a query function');

  async function probe(fn) {
    try { return { ok: true, value: await fn() }; }
    catch (error) { return { ok: false, error: error?.code || 'probe_failed' }; }
  }
  async function tableExists(name) {
    const rows = await query('SELECT to_regclass($1) AS reg', [`alsvid_v2.${name}`]);
    return Boolean(rows[0]?.reg);
  }
  async function countRows(name, where = '') {
    if (!(await tableExists(name))) return null;
    const rows = await query(`SELECT count(*)::int AS n FROM ${name} ${where}`);
    return Number(rows[0]?.n || 0);
  }
  const row = (id, name, status, evidence, touch) => ({ id, name, status, evidence, touch });
  const unknown = (id, name, touch, error) =>
    row(id, name, 'unknown', `实时探测失败（${error}），状态未知，不沿用旧台账结论`, touch);

  async function collect() {
    const groups = [];

    // ---- 交易通电 ----
    const trade = [];
    {
      const p = await probe(async () => {
        if (!(await tableExists('payment_providers'))) return { schemaReady: false };
        const rows = await query(`SELECT count(*)::int AS total,
          count(*) FILTER (WHERE credential_hint IS NOT NULL)::int AS configured,
          count(*) FILTER (WHERE enabled)::int AS enabled FROM payment_providers`);
        return { schemaReady: true, ...rows[0] };
      });
      if (!p.ok) trade.push(unknown('payments', '线上支付（6 家适配器）', '商城运营 › 线上支付', p.error));
      else if (!p.value.schemaReady) trade.push(row('payments', '线上支付（6 家适配器）', 'ready',
        '适配器代码就绪，但 payment_providers 表不存在（迁移 180 未应用），未通电', '商城运营 › 线上支付'));
      else if (!p.value.configured) trade.push(row('payments', '线上支付（6 家适配器）', 'blocked',
        `适配器代码就绪，${p.value.total} 家均未填商户凭据，未通电（旧台账误标「已完成」）`, '商城运营 › 线上支付'));
      else if (!p.value.enabled) trade.push(row('payments', '线上支付（6 家适配器）', 'ready',
        `${p.value.configured} 家已填凭据但未启用`, '商城运营 › 线上支付'));
      else trade.push(row('payments', '线上支付（6 家适配器）', 'live',
        `${p.value.enabled} 家已启用、${p.value.configured} 家已填凭据`, '商城运营 › 线上支付'));
    }
    {
      const p = await probe(async () => {
        const rows = await query(`SELECT count(*)::int AS total,
          count(*) FILTER (WHERE published IS NOT NULL)::int AS published,
          count(*) FILTER (WHERE coalesce(draft::text,'') LIKE '%{{TODO\\_%' ESCAPE '\\'
            OR coalesce(published::text,'') LIKE '%{{TODO\\_%' ESCAPE '\\')::int AS todo
          FROM site_pages WHERE path LIKE '/legal/%'`);
        return rows[0];
      });
      if (!p.ok) trade.push(unknown('legal-pages', '德国法定页面（6 页 × 3 语言）', '商城运营 › 页面管理', p.error));
      else if (p.value.published > 0 && p.value.todo === 0) trade.push(row('legal-pages',
        '德国法定页面（6 页 × 3 语言）', 'live', `已发布 ${p.value.published} 页，无 TODO 占位符`, '商城运营 › 页面管理'));
      else trade.push(row('legal-pages', '德国法定页面（6 页 × 3 语言）', 'blocked',
        `共 ${p.value.total} 页、已发布 ${p.value.published} 页、含 TODO 占位符 ${p.value.todo} 页；卡主体与法律文本，代码主动阻断带占位符发布`,
        '商城运营 › 页面管理'));
    }
    {
      const missing = [
        env.ALSVID_CONSUMER_REGISTRATION === '1' ? null : 'ALSVID_CONSUMER_REGISTRATION=1',
        env.RESEND_API_KEY ? null : 'RESEND_API_KEY',
        env.ALSVID_MAIL_FROM ? null : 'ALSVID_MAIL_FROM',
        String(env.ALSVID_REGISTRATION_SECRET || '').length >= 32 ? null : 'ALSVID_REGISTRATION_SECRET(≥32)',
      ].filter(Boolean);
      trade.push(missing.length
        ? row('consumer-registration', '消费者注册 / 验证码登录', 'blocked',
          `代码就绪，未通电：缺 ${missing.join('、')}`, '车主与车辆 › 消费者管理')
        : row('consumer-registration', '消费者注册 / 验证码登录', 'live',
          '注册开关与发信配置齐全', '车主与车辆 › 消费者管理'));
    }
    {
      const p = await probe(() => countRows('storefront_orders'));
      if (!p.ok) trade.push(unknown('b2c-orders', '商城订单（询价报价模式）', '商城运营 › 订单管理', p.error));
      else trade.push(row('b2c-orders', '商城订单（询价报价模式）', p.value ? 'live' : 'ready',
        p.value == null ? '订单表不存在' : `已有 ${p.value} 张订购申请；这是报价流程，不是自助结账`,
        '商城运营 › 订单管理'));
    }
    {
      // 装修故障必须在台账显形：迁移 203 四列（label/deleted_at 等）未应用时，
      // 装修接口靠兼容探测降级运行（别名/软删除不可用），不能标 live 掩盖。
      const p = await probe(async () => {
        if (!(await tableExists('site_pages')) || !(await tableExists('site_page_versions'))) return { schemaReady: false };
        const cols = await query(`SELECT table_name,column_name FROM information_schema.columns
          WHERE (table_name='site_pages' AND column_name IN ('published_label','draft_label'))
             OR (table_name='site_page_versions' AND column_name IN ('label','deleted_at'))`);
        const has = (t, c) => cols.some(r => r.table_name === t && r.column_name === c);
        const missing = [
          has('site_pages', 'published_label') ? null : 'site_pages.published_label',
          has('site_pages', 'draft_label') ? null : 'site_pages.draft_label',
          has('site_page_versions', 'label') ? null : 'site_page_versions.label',
          has('site_page_versions', 'deleted_at') ? null : 'site_page_versions.deleted_at',
        ].filter(Boolean);
        const pages = await query(`SELECT count(*)::int AS total,
          count(*) FILTER (WHERE published IS NOT NULL)::int AS published FROM site_pages`);
        const versions = await query('SELECT count(*)::int AS total FROM site_page_versions');
        return { schemaReady: true, missing, pages: pages[0], versions: versions[0].total };
      });
      if (!p.ok) trade.push(unknown('cms-decoration', '店铺装修 / 公共区域 / 页面管理（CMS）', '商城运营 › 店铺装修', p.error));
      else if (!p.value.schemaReady) trade.push(row('cms-decoration', '店铺装修 / 公共区域 / 页面管理（CMS）', 'blocked',
        'site_pages / site_page_versions 表不存在，装修接口不可用', '商城运营 › 店铺装修'));
      else if (p.value.missing.length) trade.push(row('cms-decoration', '店铺装修 / 公共区域 / 页面管理（CMS）', 'blocked',
        `迁移 203 未应用，缺列 ${p.value.missing.join('、')}：装修列表/公共/页面管理靠兼容探测降级运行（页面 ${p.value.pages.total} 个、已发布 ${p.value.pages.published} 个、历史版本 ${p.value.versions} 个），版本别名与历史版本软删除不可用，待维护窗口执行 203`,
        '商城运营 › 店铺装修'));
      else trade.push(row('cms-decoration', '店铺装修 / 公共区域 / 页面管理（CMS）', 'live',
        `页面 ${p.value.pages.total} 个、已发布 ${p.value.pages.published} 个、历史版本 ${p.value.versions} 个，迁移 203 四列齐全`,
        '商城运营 › 店铺装修'));
    }
    groups.push({ title: '交易通电', rows: trade });

    // ---- 主数据（框架 B 的实时证据）----
    const master = [];
    {
      const p = await probe(async () => {
        const vehicles = await query(
          `SELECT name, model, specs FROM products WHERE kind='vehicle' AND deleted_at IS NULL ORDER BY model, name`);
        const skuRows = await query(`SELECT count(*)::int AS total,
          count(*) FILTER (WHERE disabled)::int AS disabled FROM skus`);
        const fieldRows = await query(`SELECT count(*)::int AS n FROM fields
          WHERE enabled AND level='product' AND templates::text LIKE '%EBI%'`);
        return { vehicles, skus: skuRows[0], fieldCount: Number(fieldRows[0]?.n || 0) };
      });
      if (!p.ok) master.push(unknown('master-data', '整车主数据与参数完整度', '产品研发 › 整车产品', p.error));
      else {
        const detail = p.value.vehicles.map(v => {
          const c = paramCompleteness(v.specs);
          return `${v.model || v.name} 参数 ${c.filled}/${c.total}（待录入 ${c.missing.length}）`;
        }).join('；');
        const anyMissing = p.value.vehicles.some(v => paramCompleteness(v.specs).missing.length > 0);
        master.push(row('master-data', '整车主数据与参数完整度', anyMissing ? 'ready' : 'live',
          `${p.value.vehicles.length} 个整车主档、字段字典 EBI 参数 ${p.value.fieldCount} 项。${detail || '暂无整车主档'}`,
          '产品研发 › 整车产品'));
        master.push(row('sku-residue', '颜色 / SKU 残留（停用 SKU）',
          p.value.skus.disabled ? 'legacy' : 'live',
          p.value.skus.disabled
            ? `共 ${p.value.skus.total} 个 SKU，其中 ${p.value.skus.disabled} 个已停用（前台不展示，编辑页「停用/残留 SKU」区可核对与重新启用；是否彻底删除待裁决）`
            : `共 ${p.value.skus.total} 个 SKU，无停用残留`,
          '产品研发 › 整车产品 › 产品详情'));
      }
    }
    {
      // 数据完整度三维：图集 / SKU 价格覆盖 / 三语标题（与参数维并列，缺表标 unknown 不虚构）
      const p = await probe(async () => {
        if (!(await tableExists('product_media')) || !(await tableExists('storefront_offers')) || !(await tableExists('storefront_listings'))) return null;
        const gallery = await query(`SELECT p.model, p.name, count(m.id) FILTER (WHERE m.content_type LIKE 'image/%')::int AS images
          FROM products p LEFT JOIN product_media m ON m.product_id=p.id
          WHERE p.kind='vehicle' AND p.deleted_at IS NULL AND p.status='启用' GROUP BY p.id,p.model,p.name ORDER BY p.model`);
        const price = await query(`SELECT count(*)::int AS total,
          count(*) FILTER (WHERE EXISTS (SELECT 1 FROM storefront_offers o WHERE o.sku_uuid=s.entity_uuid AND o.published))::int AS priced
          FROM skus s JOIN products p ON p.entity_uuid=s.product_uuid
          WHERE NOT s.disabled AND p.kind='vehicle' AND p.deleted_at IS NULL AND p.status='启用'`);
        const i18n = await query(`SELECT count(*)::int AS total,
          count(*) FILTER (WHERE coalesce(published->'languages'->'de'->>'title','')='')::int AS miss_de,
          count(*) FILTER (WHERE coalesce(published->'languages'->'en'->>'title','')='')::int AS miss_en,
          count(*) FILTER (WHERE coalesce(published->'languages'->'zh'->>'title','')='')::int AS miss_zh
          FROM storefront_listings WHERE channel='website' AND published IS NOT NULL`);
        return { gallery, price: price[0], i18n: i18n[0] };
      });
      if (!p.ok || !p.value) master.push(unknown('data-completeness', '数据完整度（图集/价格/三语）', '产品研发 › 整车产品', p.ok ? '相关表缺失' : p.error));
      else {
        const noImg = p.value.gallery.filter(g => !g.images);
        const thin = p.value.gallery.filter(g => g.images > 0 && g.images < 6);
        const total = Number(p.value.price.total || 0), priced = Number(p.value.price.priced || 0);
        const missDe = Number(p.value.i18n.miss_de || 0), missEn = Number(p.value.i18n.miss_en || 0), missZh = Number(p.value.i18n.miss_zh || 0);
        const miss = missDe + missEn + missZh;
        master.push(row('data-completeness', '数据完整度（图集/价格/三语）',
          (noImg.length || priced < total || miss) ? 'ready' : 'live',
          `图集：${p.value.gallery.map(g => `${g.model || g.name} ${Number(g.images || 0)} 张`).join('、') || '无启用整车'}${noImg.length ? `（${noImg.length} 款零图）` : ''}${thin.length ? `（${thin.length} 款少于 6 张）` : ''}；SKU 公开价覆盖 ${priced}/${total}；已发布 listing ${p.value.i18n.total} 个，三语标题缺失 de ${missDe} / en ${missEn} / zh ${missZh}`,
          '产品研发 › 整车产品 / 商城运营 › 商品列表'));
      }
    }
    groups.push({ title: '主数据', rows: master });

    // ---- 运营模块 ----
    const ops = [];
    {
      const p = await probe(async () => ({
        quotations: await countRows('procurement_quotations'),
        orders: await countRows('procurement_purchase_orders'),
      }));
      if (!p.ok) ops.push(unknown('procurement', '采购管理（询价→采购单→收货）', '工厂生产 › 采购管理', p.error));
      else ops.push(row('procurement', '采购管理（询价→采购单→收货）',
        (p.value.quotations || p.value.orders) ? 'live' : 'ready',
        `询价 ${p.value.quotations ?? '表缺失'} 条、采购单 ${p.value.orders ?? '表缺失'} 条；导航入口已挂工厂生产域`,
        '工厂生产 › 采购管理'));
    }
    {
      const p = await probe(async () => {
        if (!(await tableExists('seo_traffic_sources'))) return null;
        const rows = await query(`SELECT count(*)::int AS total,
          count(*) FILTER (WHERE credential_hint IS NOT NULL)::int AS configured,
          count(*) FILTER (WHERE enabled)::int AS enabled FROM seo_traffic_sources`);
        return rows[0];
      });
      if (!p.ok) ops.push(unknown('seo-traffic', 'SEO 与流量中心（外部拉取）', '商城运营 › SEO 与流量中心', p.error));
      else if (!p.value) ops.push(row('seo-traffic', 'SEO 与流量中心（外部拉取）', 'ready',
        '技术 SEO 自爬与转化分析可用；外部拉取配置表不存在', '商城运营 › SEO 与流量中心'));
      else ops.push(row('seo-traffic', 'SEO 与流量中心（外部拉取）',
        p.value.enabled ? 'live' : 'blocked',
        `技术 SEO 自爬与转化分析可用；外部数据源 ${p.value.total} 个、已填凭据 ${p.value.configured} 个、已启用 ${p.value.enabled} 个`,
        '商城运营 › SEO 与流量中心'));
    }
    ops.push(row('marketing', '市场部（站外推广/社媒/返利/触达）', 'framework',
      '除营销素材与三语翻译外为框架页：无业务表、无接口，页面明示不执行发券/返利/邮件。优惠券配置在商城「价格设置」，与市场部框架页是两张皮，待收敛（框架 H）',
      '市场部'));
    ops.push(row('order-chains', '三条订单链（商城/经销商/B2B 销售）', 'framework',
      '三条链各有订单/付款/发货/退货表，哪条是主链、报表口径以谁为准待裁决（框架 D），未裁决前不合并',
      'B2B渠道 / 经销商 / 商城运营'));
    groups.push({ title: '运营模块', rows: ops });

    // ---- 孤儿与遗留（只标注，不擅自删除；去留待裁决）----
    const legacy = [];
    {
      const p = await probe(async () => {
        const present = [];
        let rowsTotal = 0;
        for (const name of DISTRIBUTOR_TABLES) {
          const n = await countRows(name);
          if (n != null) { present.push(name); rowsTotal += n; }
        }
        return { present, rowsTotal };
      });
      if (!p.ok) legacy.push(unknown('distributor-tables', 'distributor_* 分销商表（迁移 162）', 'docs/legacy-orphans.md', p.error));
      else if (!p.value.present.length) legacy.push(row('distributor-tables',
        'distributor_* 分销商表（迁移 162）', 'live', '表已不存在，无残留', 'docs/legacy-orphans.md'));
      else legacy.push(row('distributor-tables', 'distributor_* 分销商表（迁移 162）', 'legacy',
        `${p.value.present.length} 张表仍在（${p.value.present.join('、')}），合计 ${p.value.rowsTotal} 行；全仓无代码引用，是已放弃的另一套 B2B 模型。删除需迁移+维护窗口，待裁决`,
        'docs/legacy-orphans.md'));
    }
    legacy.push(row('inventory-8090', 'inventory-8090 旧口径库存快照', 'legacy',
      '只读快照接口 GET /api/inventory-8090/snapshot 与原生库存核算并存（双口径）；无后台页面入口。保留或下线待裁决',
      '系统设置 › 规则与接口'));
    legacy.push(row('legacy-apps', '遗留应用 alsvid-v1 / alsvid-next 与旧站组件', 'legacy',
      'apps/alsvid-v1、apps/alsvid-next、admin-web/src/original-home、admin-web/src/website 与现行 8089/8091 并存，易误改误读；现行口径只有 apps/admin-api + admin-web + storefront。删除待裁决',
      'docs/legacy-orphans.md'));
    legacy.push(row('master-tracker', '总控台账 docs/project/ALSVID-MASTER-TRACKER.md', 'legacy',
      '基准 2026-12-01，写「Mac 本地为开发主源」，与 12-24「GitHub 为主、部署 CX23」裁决冲突；只能当需求清单，不能当状态依据。状态以本页实时探测为准',
      'docs/legacy-orphans.md'));
    groups.push({ title: '孤儿与遗留（待裁决，不擅自删除）', rows: legacy });

    const counts = {};
    for (const group of groups) for (const item of group.rows) counts[item.status] = (counts[item.status] || 0) + 1;
    return { generatedAt: new Date().toISOString(), counts, groups };
  }

  return { collect };
}

module.exports = { createModuleLedger, DISTRIBUTOR_TABLES };
