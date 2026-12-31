'use strict';
/**
 * 治理层（第二阶段，无迁移）：权限分权 + 财务期间软锁。
 *
 * 为什么用 audit_log 承载：app_users.role 有 CHECK 约束（admin/viewer/owner/dealer/supplier），
 * 新增角色必须改约束=迁移，CX23 schema 门禁下本阶段禁止。audit_log 已是全系统审计与
 * 幂等记录的既有载体（finance.js 用它防重放），在此以 append-only 事件记录：
 *   access.scope.set   {userId, username, domains[]}   viewer 按域只读范围（最新一条生效，空数组=全域只读）
 *   finance.period.lock / finance.period.unlock {period:'YYYY-MM', reason}
 * 边界明示：这是接口层纪律锁，直连 SQL 可绕；硬锁（触发器/期间表）待维护窗口迁移。
 */
const { createPool } = require('./db-pool');

const DOMAINS = [
  ['operations', '运营管理'], ['product', '产品研发'], ['mall', '商城运营'],
  ['marketing', '市场部'], ['b2b-channels', 'B2B渠道'], ['b2b', '经销商'],
  ['delivery', '工厂生产'], ['warehouse', '库存中心'], ['finance', '财务对账'],
  ['customers', '车主与车辆'], ['service', '售后服务'], ['settings', '系统设置'],
];
const DOMAIN_KEYS = DOMAINS.map(([key]) => key);

// API 路径 → 业务域。顺序敏感：先具体后宽泛。未映射路径对已设范围的 viewer 一律拒绝（fail-closed）。
const PATH_DOMAIN = [
  [/^\/api\/finance(\/|$)/, 'finance'],
  [/^\/api\/orders\/overview/, 'operations'],
  [/^\/api\/support(\/|$)/, 'operations'],
  [/^\/api\/tech-support(\/|$)/, 'service'],
  [/^\/api\/dealer\/extras$/, 'b2b'],
  [/^\/api\/reports(\/|$)/, 'operations'],
  [/^\/api\/marketing(\/|$)/, 'marketing'],
  [/^\/api\/seo(\/|$)/, 'marketing'],
  [/^\/api\/traffic(\/|$)/, 'marketing'],
  [/^\/api\/sales-orders(\/|$)/, 'b2b-channels'],
  [/^\/api\/dealer(-applications|-benefits|-returns)?(\/|$)/, 'b2b'],
  [/^\/api\/portal-management\/dealer/, 'b2b'],
  [/^\/api\/portal-management\/(vehicle|service)/, 'customers'],
  [/^\/api\/portal-admin(\/|$)/, 'settings'],
  [/^\/api\/(accounts|audit|backups|system|module-ledger)(\/|$)/, 'settings'],
  [/^\/api\/(production|procurement|factories|deliveries|delivery|logistics|tracking)(\/|$)/, 'delivery'],
  [/^\/api\/(inventory|warehouse|warehouses|assets|stocktake|shipping-rate)(\/|$)/, 'warehouse'],
  [/^\/api\/(storefront|catalog|cms|shop|payment|media|asset|public|layout|site|colour|reviews)(\/|$)/, 'mall'],
  [/^\/api\/(customers|consumer|owner|test-rides|store-appointments|public-locations|vehicles|vins)(\/|$)/, 'customers'],
  [/^\/api\/(service|repairs|repair|warranty|fitments|substitutes)(\/|$)/, 'service'],
  [/^\/api\/(products|skus|colors|fields|dictionaries|search|summary|meta|bom|product)(\/|$)/, 'product'],
];

function domainForPath(path) {
  for (const [pattern, domain] of PATH_DOMAIN) if (pattern.test(path)) return domain;
  return null;
}

/** viewer 分权判定：未设范围（null/空）= 全域只读（存量行为）；设了范围只读所选域。 */
function viewerMayRead(path, scopes) {
  if (!Array.isArray(scopes) || scopes.length === 0) return true;
  const domain = domainForPath(path);
  return domain !== null && scopes.includes(domain);
}

const periodOf = dateText => (typeof dateText === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateText) ? dateText.slice(0, 7) : null);
const validPeriod = period => typeof period === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(period);

/** 由锁/解锁事件流折叠出当前已锁期间（纯函数，可测）。 */
function foldLockedPeriods(events) {
  const locked = new Map();
  for (const event of events || []) {
    const period = event?.period;
    if (!validPeriod(period)) continue;
    if (event.action === 'finance.period.lock') locked.set(period, event);
    else if (event.action === 'finance.period.unlock') locked.delete(period);
  }
  return [...locked.values()].sort((a, b) => a.period.localeCompare(b.period));
}

function fail(message, statusCode = 400, code) {
  throw Object.assign(new Error(message), { statusCode, code });
}

function createGovernanceStore(url) {
  const pool = createPool(url, { max: 4, connectionTimeoutMillis: 15000 });
  const scopeCache = new Map(); // userId -> {scopes, at}
  const SCOPE_TTL_MS = 30_000;

  async function getScopes(userId) {
    const hit = scopeCache.get(userId);
    if (hit && Date.now() - hit.at < SCOPE_TTL_MS) return hit.scopes;
    const row = (await pool.query(
      "SELECT after_json FROM audit_log WHERE action='access.scope.set' AND target=$1 ORDER BY id DESC LIMIT 1",
      [`accounts/${userId}`],
    )).rows[0];
    const scopes = row ? (JSON.parse(typeof row.after_json === 'string' ? row.after_json : JSON.stringify(row.after_json || {})).domains || []) : null;
    scopeCache.set(userId, { scopes, at: Date.now() });
    return scopes;
  }

  async function listScopes() {
    const rows = (await pool.query(
      `SELECT DISTINCT ON (target) target, after_json FROM audit_log
       WHERE action='access.scope.set' ORDER BY target, id DESC`,
    )).rows;
    const out = {};
    for (const row of rows) {
      const data = typeof row.after_json === 'string' ? JSON.parse(row.after_json) : row.after_json;
      if (data?.userId) out[data.userId] = data.domains || [];
    }
    return out;
  }

  async function setScopes(actor, userId, domains) {
    if (!Array.isArray(domains) || domains.some(d => !DOMAIN_KEYS.includes(d))) fail('权限域无效');
    const unique = [...new Set(domains)];
    const user = (await pool.query('SELECT id,username,role FROM app_users WHERE id=$1', [userId])).rows[0];
    if (!user) fail('账号不存在', 404);
    if (user.role !== 'viewer') fail('仅只读账号可按域分权；管理员为全域权限', 409);
    const record = { userId, username: user.username, domains: unique };
    await pool.query(
      'INSERT INTO audit_log(actor,action,target,after_json) VALUES($1,$2,$3,$4)',
      [actor, 'access.scope.set', `accounts/${userId}`, JSON.stringify(record)],
    );
    scopeCache.delete(userId);
    return record;
  }

  async function periodEvents(client) {
    const q = client || pool;
    const rows = (await q.query(
      `SELECT actor,action,after_json,created_at FROM audit_log
       WHERE action IN ('finance.period.lock','finance.period.unlock') ORDER BY id`,
    )).rows;
    return rows.map(row => {
      const data = typeof row.after_json === 'string' ? JSON.parse(row.after_json) : (row.after_json || {});
      return { action: row.action, period: data.period, reason: data.reason || '', actor: row.actor, at: row.created_at };
    });
  }

  async function lockedPeriods(client) {
    return foldLockedPeriods(await periodEvents(client));
  }

  async function setPeriodLock(actor, period, lock, reason) {
    if (!validPeriod(period)) fail('期间格式须为 YYYY-MM');
    const note = typeof reason === 'string' ? reason.trim().slice(0, 500) : '';
    if (!lock && !note) fail('解锁已结期间须填写原因');
    const current = await lockedPeriods();
    const isLocked = current.some(item => item.period === period);
    if (lock && isLocked) fail(`期间 ${period} 已锁定`, 409);
    if (!lock && !isLocked) fail(`期间 ${period} 未锁定`, 409);
    await pool.query(
      'INSERT INTO audit_log(actor,action,target,after_json) VALUES($1,$2,$3,$4)',
      [actor, lock ? 'finance.period.lock' : 'finance.period.unlock', `finance/periods/${period}`, JSON.stringify({ period, reason: note })],
    );
    return { period, locked: lock };
  }

  /** 软锁提醒（不硬拦）：业务日期所在期间已锁则返回提醒文案，否则 null。一人+AI 框架下登记不拦截、只标红提醒。 */
  async function periodWarning(client, dateText, label = '业务日期') {
    const period = periodOf(dateText);
    if (!period) return null;
    const locked = await lockedPeriods(client).catch(() => []);
    return locked.some(item => item.period === period)
      ? `${label}所在期间 ${period} 已软锁结账，本次登记已保存但请复核；如属更正请先解锁并填写原因`
      : null;
  }

  /** 财务写入前校验：业务日期所在期间已锁则拒绝。client 为事务连接，保证与写入同事务读锁状态。 */
  async function assertPeriodOpen(client, dateText, label = '业务日期') {
    const period = periodOf(dateText);
    if (!period) return;
    const locked = await lockedPeriods(client);
    if (locked.some(item => item.period === period)) {
      fail(`${label}所在期间 ${period} 已结账锁定，不能再登记或修改；如需更正请先解锁并填写原因`, 409, 'PERIOD_LOCKED');
    }
  }

  return { getScopes, listScopes, setScopes, lockedPeriods, setPeriodLock, assertPeriodOpen, periodWarning };
}

module.exports = { DOMAINS, DOMAIN_KEYS, domainForPath, viewerMayRead, foldLockedPeriods, validPeriod, periodOf, createGovernanceStore };
