'use strict';

const { createHmac, timingSafeEqual, randomBytes } = require('node:crypto');
const locales = ['zh', 'en', 'de'];
const devices = ['desktop', 'mobile'];
const slots = locales.flatMap(locale => devices.map(device => ({ locale, device })));
const secret = () => String(process.env.ALSVID_PREVIEW_SECRET || '').trim();

function fail(message, statusCode = 409) { throw Object.assign(new Error(message), { statusCode }); }
function signature(body) {
  if (Buffer.byteLength(secret()) < 32) fail('预览密钥尚未配置', 503);
  return createHmac('sha256', secret()).update('cms-home-review:' + body).digest('base64url');
}
function sign(value) {
  const body = Buffer.from(JSON.stringify(value)).toString('base64url');
  return body + '.' + signature(body);
}
function verify(token, type) {
  if (typeof token !== 'string' || token.length > 4096) fail('预览凭证无效');
  const parts = token.split('.');
  if (parts.length !== 2) fail('预览凭证无效');
  const [body, sig] = parts, a = Buffer.from(sig), b = Buffer.from(signature(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) fail('预览凭证无效');
  let value;
  try { value = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch (_) { fail('预览凭证无效'); }
  if (value?.type !== type || !Number.isSafeInteger(value.exp) || Date.now() >= value.exp) fail('预览凭证失效，请重新检查');
  return value;
}
function target(page, actor) {
  const isHome = page?.pageType === 'home' && page.path === '/';
  const isCustom = page?.pageType === 'custom' && typeof page.path === 'string' && page.path.startsWith('/') && page.path !== '/';
  if (!page || (!isHome && !isCustom) || !locales.includes(page.locale) || !page.draft || !Number.isSafeInteger(page.revision) || !actor) fail('页面没有可发布的草稿');
  return { id: String(page.id), path: page.path, revision: page.revision, sourceLocale: page.locale, actor: String(actor) };
}
function same(a, b) { return ['id', 'path', 'revision', 'sourceLocale', 'actor', 'locale', 'device'].every(key => a[key] === b[key]); }
function start(page, actor) {
  const base = target(page, actor), session = randomBytes(16).toString('hex'), exp = Date.now() + 30 * 60 * 1000;
  return { session, revision: base.revision, slots: slots.map(slot => ({
    ...slot, draft: slot.locale === base.sourceLocale,
    token: sign({ ...base, ...slot, draft: slot.locale === base.sourceLocale, session, exp, type: 'preview' }),
  })) };
}
function read(token) {
  const ticket = verify(token, 'preview');
  if (!slots.some(slot => slot.locale === ticket.locale && slot.device === ticket.device) || typeof ticket.path !== 'string' || !ticket.path.startsWith('/')) fail('预览类型无效');
  return ticket;
}
function rendered(ticket, page) {
  if (!same(ticket, { ...target(page, ticket.actor), locale: ticket.locale, device: ticket.device })) fail('草稿已修改，请重新开始预览');
  return sign({ ...ticket, type: 'rendered' });
}
function approve(page, actor, session, receipts, direct = false) {
  const current = target(page, actor);
  // 一人公司放宽：管理员可直接发布，六项预览变可选（草稿/版本快照/审计仍保留）。
  if (direct) return { direct: true, slots: [] };
  if (typeof session !== 'string' || !Array.isArray(receipts) || receipts.length !== 6) fail('必须确认全部六项预览');
  const seen = new Set();
  for (const token of receipts) {
    const receipt = verify(token, 'rendered');
    if (receipt.session !== session || !same(receipt, { ...current, locale: receipt.locale, device: receipt.device }) || !slots.some(slot => slot.locale === receipt.locale && slot.device === receipt.device)) fail('预览与当前草稿或账号不匹配');
    seen.add(receipt.locale + ':' + receipt.device);
  }
  if (seen.size !== 6) fail('必须确认六种不同预览');
  return { session, slots: [...seen] };
}
function requireReviewedRelease(page, actor, input = {}) {
  if (!(page.pageType === 'home' && page.path === '/') && page.pageType !== 'custom') return null;
  if (!actor) fail('页面草稿须由管理员发布');
  return approve(page, actor, input.session, input.receipts, input.directPublish === true);
}

module.exports = { start, read, rendered, approve, requireReviewedRelease };
