'use strict';
/**
 * 客服台 + 飞书对接框架（一人+AI辅助）。
 * 现状：仓库无飞书代码（仅注册邮件回复地址提及飞书邮箱）；凭据走环境变量，不编造：
 *   FEISHU_WEBHOOK_URL        群机器人 webhook（推送咨询/询价到飞书）
 *   FEISHU_VERIFICATION_TOKEN 事件回调校验 token（飞书开放平台）
 *   FEISHU_APP_ID/SECRET      预留（发消息 API，配置后状态显示）
 * 流程：独立站访客咨询 → 系统客服台建会话 → 飞书机器人推送 → 用户在飞书回复
 *       （回复文本带 [#会话短号] 或引用）→ 回调写入会话 → 客服台可见/回传客户（邮件未通电时先站内）。
 * 会话存 audit_log 事件折叠（无迁移）；AI 草稿只出模板、价格留空待填，绝不编造报价。
 */
const { createPool } = require('./db-pool');
const { uuidv7 } = require('./uuidv7');

const fail = (m, s = 400) => { throw Object.assign(new Error(m), { statusCode: s }); };
const clean = (v, max) => String(v ?? '').trim().slice(0, max);

function feishuConfig(env = process.env) {
  return {
    webhook: !!env.FEISHU_WEBHOOK_URL,
    verificationToken: !!env.FEISHU_VERIFICATION_TOKEN,
    app: !!(env.FEISHU_APP_ID && env.FEISHU_APP_SECRET),
    callbackPath: '/api/support/feishu/callback',
    visitorPath: '/api/support/visitor',
    envKeys: ['FEISHU_WEBHOOK_URL', 'FEISHU_VERIFICATION_TOKEN', 'FEISHU_APP_ID', 'FEISHU_APP_SECRET'],
  };
}

/** AI 回复草稿（规则模板）：识别意图与语言，价格/交期留空待人工填，不编造。 */
function aiDraft(text) {
  const t = String(text || '').toLowerCase();
  const lang = /[\u4e00-\u9fa5]/.test(t) ? 'zh' : /\b(preis|lieferung|garantie|faltbar|wie viel)\b/.test(t) ? 'de' : 'en';
  const intent = /price|preis|价格|多少钱|报价|quote|angebot/.test(t) ? 'price'
    : /ship|liefer|发货|运费|delivery|versand/.test(t) ? 'shipping'
    : /warranty|garantie|保修|质保|repair|维修/.test(t) ? 'warranty'
    : /fold|falt|折叠/.test(t) ? 'fold' : 'general';
  const T = {
    zh: { price: '您好，感谢咨询。您问的车型报价为 [待填金额/币种]，含 [待填：运费/税费口径]。确认后我们为您生成订购申请。', shipping: '您好，我们从中国直发德国，运费与时效为 [待填]。请留下邮编以便准确报价。', warranty: '您好，保修范围为 [待填]。请提供 VIN 与故障描述，我们安排售后处理。', fold: '您好，该车型支持快速折叠，折叠尺寸为 [待填]。需要我们发演示视频吗？', general: '您好，感谢咨询 ALSVID。请告诉我们您关注的车型与问题，我们尽快回复。' },
    de: { price: 'Hallo, danke für Ihre Anfrage. Der Preis beträgt [Betrag/Währung eintragen], inkl. [Versand/Steuern eintragen]. Danach erstellen wir Ihre Bestellanfrage.', shipping: 'Hallo, wir versenden direkt aus China nach Deutschland. Versandkosten und Lieferzeit: [eintragen]. Bitte senden Sie uns Ihre PLZ.', warranty: 'Hallo, die Garantie umfasst [eintragen]. Bitte senden Sie uns VIN und Fehlerbeschreibung.', fold: 'Hallo, das Modell ist schnell faltbar, Faltmaß: [eintragen]. Sollen wir ein Video senden?', general: 'Hallo, danke für Ihre Anfrage an ALSVID. Welches Modell interessiert Sie?' },
    en: { price: 'Hello, thanks for your enquiry. The price is [amount/currency], including [shipping/tax terms]. We will then create your order request.', shipping: 'Hello, we ship directly from China to Germany. Shipping cost and lead time: [fill in]. Please share your postcode.', warranty: 'Hello, warranty covers [fill in]. Please share your VIN and a description of the issue.', fold: 'Hello, this model folds quickly; folded size: [fill in]. Shall we send a demo video?', general: 'Hello, thanks for contacting ALSVID. Which model are you interested in?' },
  };
  return { lang, intent, draft: T[lang][intent], note: 'AI 草稿：方括号须人工填实后发送，价格不自动生成' };
}

function foldConversations(events) {
  const map = new Map();
  for (const e of events) {
    const d = typeof e.after_json === 'string' ? JSON.parse(e.after_json) : (e.after_json || {});
    if (e.action === 'support.conv.create') {
      map.set(d.id, { id: d.id, shortId: String(d.id).slice(0, 8), source: d.source, name: d.name, contact: d.contact, subject: d.subject, status: 'open', messages: [{ from: 'customer', text: d.text, at: e.created_at }], createdAt: e.created_at, updatedAt: e.created_at });
    } else {
      const conv = map.get(d.id);
      if (!conv) continue;
      if (e.action === 'support.conv.reply') conv.messages.push({ from: d.from, text: d.text, at: e.created_at });
      if (e.action === 'support.conv.status') conv.status = d.status;
      conv.updatedAt = e.created_at;
    }
  }
  return [...map.values()].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

function createSupportDesk(url, env = process.env) {
  const pool = createPool(url, { max: 4, connectionTimeoutMillis: 15000 });
  const emit = (actor, action, id, data) =>
    pool.query('INSERT INTO audit_log(actor,action,target,after_json) VALUES($1,$2,$3,$4)', [actor, action, `support/${id}`, JSON.stringify(data)]);

  async function list() {
    const rows = (await pool.query(
      "SELECT action,after_json,created_at FROM audit_log WHERE action LIKE 'support.conv.%' ORDER BY id")).rows;
    const conversations = foldConversations(rows);
    let serviceRequests = [];
    try {
      serviceRequests = (await pool.query(
        `SELECT s.id, s.description, s.status, s.created_at AS "createdAt", v.vin, u.username
         FROM portal_service_requests s JOIN vins v ON v.id=s.vin_id JOIN app_users u ON u.id=s.user_id
         ORDER BY s.created_at DESC LIMIT 20`)).rows;
    } catch (_) { /* 服务申请读取失败不拖垮客服台 */ }
    return { conversations, serviceRequests, feishu: feishuConfig(env) };
  }

  async function pushFeishu(conv) {
    if (!env.FEISHU_WEBHOOK_URL) return { pushed: false, reason: 'FEISHU_WEBHOOK_URL 未配置' };
    const text = `【ALSVID 咨询 #${conv.shortId}】${conv.subject || ''}\n${conv.name || '访客'} ${conv.contact || ''}\n${conv.messages[0]?.text || ''}\n回复请带 [#${conv.shortId}]，价格由你拍板后回传客户。`;
    try {
      const res = await fetch(env.FEISHU_WEBHOOK_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msg_type: 'text', content: { text } }),
        signal: AbortSignal.timeout(8000),
      });
      const body = await res.json().catch(() => ({}));
      return { pushed: res.ok && (body.code === 0 || body.StatusCode === 0), status: res.status };
    } catch (e) { return { pushed: false, reason: e.message }; }
  }

  async function create(actor, input, source = 'manual') {
    const name = clean(input.name, 80), contact = clean(input.contact, 160);
    const subject = clean(input.subject, 160), text = clean(input.text, 4000);
    if (!text) fail('咨询内容必填');
    if (source === 'visitor' && !contact) fail('请留下邮箱或电话以便回传报价');
    const id = uuidv7();
    await emit(actor, 'support.conv.create', id, { id, source, name, contact, subject, text });
    const conv = { id, shortId: id.slice(0, 8), name, contact, subject, messages: [{ text }] };
    const feishu = await pushFeishu(conv);
    return { id, shortId: conv.shortId, feishu };
  }

  async function reply(actor, id, input) {
    const text = clean(input.text, 4000);
    if (!text) fail('回复内容必填');
    const { conversations } = await list();
    if (!conversations.some(c => c.id === id)) fail('会话不存在', 404);
    await emit(actor, 'support.conv.reply', id, { id, from: input.from === 'customer' ? 'customer' : 'agent', text });
    return { id, ok: true };
  }

  async function setStatus(actor, id, status) {
    if (!['open', 'pending', 'closed'].includes(status)) fail('状态无效');
    const { conversations } = await list();
    if (!conversations.some(c => c.id === id)) fail('会话不存在', 404);
    await emit(actor, 'support.conv.status', id, { id, status });
    return { id, status };
  }

  async function draft(id) {
    const { conversations } = await list();
    const conv = conversations.find(c => c.id === id);
    if (!conv) fail('会话不存在', 404);
    const lastCustomer = [...conv.messages].reverse().find(m => m.from === 'customer');
    return aiDraft(lastCustomer?.text || conv.subject || '');
  }

  /** 飞书事件回调：URL 验证 + 消息事件。回复文本含 [#短号] 时写入对应会话，否则写入最近未关闭会话。 */
  async function feishuCallback(body) {
    if (body?.type === 'url_verification') return { challenge: body.challenge };
    const token = env.FEISHU_VERIFICATION_TOKEN;
    const got = body?.header?.token || body?.token;
    if (token && got !== token) fail('飞书回调校验失败', 403);
    const event = body?.event || {};
    let text = '';
    try { text = JSON.parse(event.message?.content || '{}').text || ''; } catch (_) { text = ''; }
    text = clean(text.replace(/@_user_\d+/g, ''), 4000);
    if (!text) return { ok: true, ignored: true };
    const { conversations } = await list();
    const match = text.match(/\[#([0-9a-f]{8})\]/i);
    const conv = (match && conversations.find(c => c.shortId === match[1].toLowerCase()))
      || conversations.find(c => c.status !== 'closed');
    if (!conv) return { ok: true, ignored: true, reason: '无未关闭会话' };
    await emit('feishu', 'support.conv.reply', conv.id, { id: conv.id, from: 'agent', text: text.replace(/\[#[0-9a-f]{8}\]/i, '').trim() });
    return { ok: true, conversationId: conv.id };
  }

  return { list, create, reply, setStatus, draft, feishuCallback, pushFeishu };
}

const visitorHits = new Map();
function registerSupportRoutes(app, store) {
  const admin = (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (req.user?.role !== 'admin') { reply.code(403).send({ error: '仅管理员可使用客服台' }); return false; }
    if (!store) { reply.code(503).send({ error: '客服台服务不可用' }); return false; }
    return true;
  };
  const wrap = fn => async (req, reply) => {
    if (!admin(req, reply)) return;
    try { return { data: await fn(req) }; }
    catch (e) { return reply.code(e.statusCode || 500).send({ error: e.statusCode ? e.message : '客服台操作失败' }); }
  };
  app.get('/api/support/conversations', wrap(() => store.list()));
  app.post('/api/support/conversations', wrap(req => store.create(req.user.username, req.body || {}, 'manual')));
  app.post('/api/support/conversations/:id/reply', wrap(req => store.reply(req.user.username, req.params.id, req.body || {})));
  app.post('/api/support/conversations/:id/status', wrap(req => store.setStatus(req.user.username, req.params.id, req.body?.status)));
  app.post('/api/support/conversations/:id/ai-draft', wrap(req => store.draft(req.params.id)));
  app.get('/api/support/feishu/config', wrap(() => feishuConfig()));
  app.post('/api/support/feishu/test', wrap(async () => {
    const r = await store.pushFeishu({ shortId: 'test', subject: '飞书对接测试', name: 'ALSVID', contact: '', messages: [{ text: '看到这条说明机器人推送已通。' }] });
    if (!r.pushed) fail(r.reason || '飞书推送失败，请检查 FEISHU_WEBHOOK_URL', 502);
    return r;
  }));
  // 独立站访客咨询（公开，限流）：建会话 + 推飞书
  app.post('/api/support/visitor', { config: { publicSupport: true } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!store) return reply.code(503).send({ error: '客服暂不可用' });
    // 经独立站代理时 req.ip 是代理地址，全站访客会共用一个限流桶；
    // 代理传客户端 IP 哈希作分桶键（格式校验后才采信），直连仍按 req.ip。
    const visitorKey = String(req.headers['x-alsvid-visitor-key'] || '');
    const bucket = /^[a-f0-9]{64}$/.test(visitorKey) ? visitorKey : (req.ip || 'unknown');
    const now = Date.now();
    // 三桶限流：访客键可轮换伪造，必须同时按真实 IP 与全局封顶；过期键定期清理防 Map 无限增长
    if (visitorHits.size > 5000) for (const [k, v] of visitorHits) if (!v.some(t => now - t < 3600_000)) visitorHits.delete(k);
    const check = (key, limit) => {
      const hits = (visitorHits.get(key) || []).filter(t => now - t < 3600_000);
      if (hits.length >= limit) { visitorHits.set(key, hits); return false; }
      hits.push(now); visitorHits.set(key, hits); return true;
    };
    if (!check(bucket, 10) || !check('ip:' + (req.ip || 'unknown'), 60) || !check('global', 600)) {
      return reply.code(429).send({ error: '咨询过于频繁，请稍后再试' });
    }
    try {
      const r = await store.create('visitor', req.body || {}, 'visitor');
      return reply.code(201).send({ data: { id: r.id, shortId: r.shortId } });
    } catch (e) { return reply.code(e.statusCode || 500).send({ error: e.statusCode ? e.message : '提交失败' }); }
  });
  // 飞书事件回调（公开，靠 verification token 校验）
  app.post('/api/support/feishu/callback', { config: { publicSupport: true } }, async (req, reply) => {
    if (!store) return reply.code(503).send({ error: '客服暂不可用' });
    try { return await store.feishuCallback(req.body || {}); }
    catch (e) { return reply.code(e.statusCode || 500).send({ error: e.statusCode ? e.message : '回调处理失败' }); }
  });
}

module.exports = { createSupportDesk, registerSupportRoutes, aiDraft, feishuConfig, foldConversations };
