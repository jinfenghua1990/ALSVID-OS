'use strict';
/**
 * 技术支持立位：手册/FAQ/下载知识入口（audit_log 事件折叠，无迁移）。
 * 与售后共用工单底座，不另建系统；条目按车型/类型维护，运营一处更新。
 */
const { createPool } = require('./db-pool');
const { uuidv7 } = require('./uuidv7');

const fail = (m, s = 400) => { throw Object.assign(new Error(m), { statusCode: s }); };
const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const KINDS = ['manual', 'faq', 'download', 'diagnosis'];

function foldEntries(events) {
  const map = new Map();
  for (const e of events) {
    const d = typeof e.after_json === 'string' ? JSON.parse(e.after_json) : (e.after_json || {});
    if (e.action === 'tech.entry.save') map.set(d.id, { ...d, updatedAt: e.created_at, actor: e.actor });
    if (e.action === 'tech.entry.delete') map.delete(d.id);
  }
  return [...map.values()].sort((a, b) => String(a.model).localeCompare(String(b.model)) || String(a.title).localeCompare(String(b.title)));
}

// 保存校验（前后端同一口径）：说明书/下载必须有链接，FAQ/故障诊断必须有内容，
// 不能只填标题就发布成一条点不开、没内容的空条目（复测异常）。
function validateEntry(input) {
  const entry = {
    id: clean(input?.id, 64) || uuidv7(),
    model: clean(input?.model, 40) || '通用',
    kind: KINDS.includes(input?.kind) ? input.kind : fail('类型无效'),
    title: clean(input?.title, 160),
    url: clean(input?.url, 500),
    body: clean(input?.body, 4000),
    locale: ['zh', 'de', 'en'].includes(input?.locale) ? input.locale : 'zh',
    status: input?.status === 'draft' ? 'draft' : 'published',
  };
  if (!entry.title) fail('标题必填');
  if (entry.url && !/^https?:\/\/\S+$/.test(entry.url)) fail('链接须为 http(s) 地址');
  if (['manual', 'download'].includes(entry.kind) && !entry.url) fail('说明书/下载必须填写链接');
  if (['faq', 'diagnosis'].includes(entry.kind) && !entry.body) fail('FAQ/故障诊断必须填写内容');
  return entry;
}

function createTechSupport(url) {
  const pool = createPool(url, { max: 4, connectionTimeoutMillis: 15000 });
  async function list() {
    const rows = (await pool.query(
      "SELECT actor,action,after_json,created_at FROM audit_log WHERE action LIKE 'tech.entry.%' ORDER BY id")).rows;
    return { entries: foldEntries(rows), kinds: KINDS };
  }
  async function save(actor, input) {
    const entry = validateEntry(input || {});
    await pool.query('INSERT INTO audit_log(actor,action,target,after_json) VALUES($1,$2,$3,$4)',
      [actor, 'tech.entry.save', `tech-support/${entry.id}`, JSON.stringify(entry)]);
    return entry;
  }
  async function remove(actor, id) {
    const { entries } = await list();
    if (!entries.some(e => e.id === id)) { const err = new Error('条目不存在'); err.statusCode = 404; throw err; }
    await pool.query('INSERT INTO audit_log(actor,action,target,after_json) VALUES($1,$2,$3,$4)',
      [actor, 'tech.entry.delete', `tech-support/${id}`, JSON.stringify({ id })]);
    return { id, deleted: true };
  }
  return { list, save, remove };
}

function registerTechSupportRoutes(app, store) {
  const guard = (req, reply, write) => {
    reply.header('Cache-Control', 'no-store');
    if (write && req.user?.role !== 'admin') { reply.code(403).send({ error: '仅管理员可维护技术支持' }); return false; }
    if (!store) { reply.code(503).send({ error: '技术支持服务不可用' }); return false; }
    return true;
  };
  app.get('/api/tech-support', async (req, reply) => {
    if (!guard(req, reply)) return;
    try { return { data: await store.list() }; } catch (_) { return reply.code(500).send({ error: '技术支持读取失败' }); }
  });
  app.post('/api/tech-support/entries', async (req, reply) => {
    if (!guard(req, reply, true)) return;
    try { return { data: await store.save(req.user.username, req.body || {}) }; }
    catch (e) { return reply.code(e.statusCode || 500).send({ error: e.statusCode ? e.message : '保存失败' }); }
  });
  app.delete('/api/tech-support/entries/:id', async (req, reply) => {
    if (!guard(req, reply, true)) return;
    try { return { data: await store.remove(req.user.username, req.params.id) }; }
    catch (e) { return reply.code(e.statusCode || 500).send({ error: e.statusCode ? e.message : '删除失败' }); }
  });
}

module.exports = { createTechSupport, registerTechSupportRoutes, foldEntries, validateEntry };
