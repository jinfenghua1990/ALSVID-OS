'use strict';

const { createHmac, timingSafeEqual, randomBytes } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');

const locales = ['zh', 'en', 'de'];
const devices = ['desktop', 'mobile'];
const slots = locales.flatMap(locale => devices.map(device => ({ locale, device })));
const secret = () => String(process.env.ALSVID_PREVIEW_SECRET || '').trim();

function fail(message, statusCode = 409) { throw Object.assign(new Error(message), { statusCode }); }
function signature(body) {
  if (Buffer.byteLength(secret()) < 32) fail('预览密钥尚未配置', 503);
  return createHmac('sha256', secret()).update('storefront-listing-review:' + body).digest('base64url');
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
function target(listing, actor, targetRevision = null) {
  if (!listing || listing.channel !== 'website' || !listing.draft || !Number.isSafeInteger(listing.revision) || !actor) fail('官网商品没有可审核的草稿');
  if (targetRevision !== null && (!Number.isSafeInteger(targetRevision) || targetRevision < 1)) fail('回滚版本无效');
  return { id: String(listing.id), slug: String(listing.slug), revision: listing.revision, actor: String(actor), targetRevision };
}
function same(a, b) { return ['id', 'slug', 'revision', 'actor', 'targetRevision', 'locale', 'device'].every(key => a[key] === b[key]); }
function needsDraft(listing, locale, targetRevision) {
  if (targetRevision !== null || !listing.published) return true;
  const { languages: draft, ...draftShared } = listing.draft;
  const { languages: published, ...liveShared } = listing.published;
  return !isDeepStrictEqual(draftShared, liveShared) || !isDeepStrictEqual(draft?.[locale], published?.[locale]);
}
function start(listing, actor, draftLocale, targetRevision = null) {
  if (!locales.includes(draftLocale) || !listing.draft?.languages?.[draftLocale]) fail('商品草稿语言无效');
  if (!listing.published && locales.some(locale => !listing.draft?.languages?.[locale])) fail('首次发布前请先完成中、英、德三种语言草稿');
  const base = target(listing, actor, targetRevision), session = randomBytes(16).toString('hex'), exp = Date.now() + 30 * 60 * 1000;
  return { session, revision: base.revision, slots: slots.map(slot => {
    const draft = slot.locale === draftLocale || needsDraft(listing, slot.locale, targetRevision);
    return { ...slot, draft, token: sign({ ...base, ...slot, draft, session, exp, type: 'preview' }) };
  }) };
}
function read(token) {
  const ticket = verify(token, 'preview');
  if (!slots.some(slot => slot.locale === ticket.locale && slot.device === ticket.device)) fail('预览类型无效');
  return ticket;
}
function rendered(ticket, listing) {
  if (!same(ticket, { ...target(listing, ticket.actor, ticket.targetRevision), locale: ticket.locale, device: ticket.device })) fail('商品草稿已修改，请重新开始预览');
  if (!ticket.draft && needsDraft(listing, ticket.locale, ticket.targetRevision)) fail('此语言需重新预览商品草稿');
  return sign({ ...ticket, type: 'rendered' });
}
function approve(listing, actor, session, receipts, targetRevision = null) {
  const current = target(listing, actor, targetRevision);
  if (typeof session !== 'string' || !Array.isArray(receipts) || receipts.length !== 6) fail('必须确认全部六项预览');
  const seen = new Set();
  for (const token of receipts) {
    const receipt = verify(token, 'rendered');
    if (receipt.session !== session || !same(receipt, { ...current, locale: receipt.locale, device: receipt.device }) || !slots.some(slot => slot.locale === receipt.locale && slot.device === receipt.device)) fail('预览与当前商品草稿或账号不匹配');
    if (!receipt.draft && needsDraft(listing, receipt.locale, targetRevision)) fail('请重新预览所有变更语言的商品草稿');
    seen.add(receipt.locale + ':' + receipt.device);
  }
  if (seen.size !== 6) fail('必须确认六种不同预览');
  return { session, slots: [...seen] };
}

module.exports = { start, read, rendered, approve };
