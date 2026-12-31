'use strict';
const { createReview } = require('./preview-review');
const { sign, verify, fail, locales, slots, same, inSlots, approveReceipts, newSession } = createReview('storefront-listing-review:');
const KEYS = ['id', 'slug', 'revision', 'actor', 'targetRevision', 'locale', 'device'];

function target(listing, actor, targetRevision = null) {
  if (!listing || listing.channel !== 'website' || !listing.draft || !Number.isSafeInteger(listing.revision) || !actor) fail('官网商品没有可审核的草稿');
  if (targetRevision !== null && (!Number.isSafeInteger(targetRevision) || targetRevision < 1)) fail('回滚版本无效');
  return { id: String(listing.id), slug: String(listing.slug), revision: listing.revision, actor: String(actor), targetRevision };
}
function start(listing, actor, draftLocale, targetRevision = null) {
  if (!locales.includes(draftLocale) || !listing.draft?.languages?.[draftLocale]) fail('商品草稿语言无效');
  if (!listing.published && locales.some(locale => !listing.draft?.languages?.[locale])) fail('首次发布前请先完成中、英、德三种语言草稿');
  const base = target(listing, actor, targetRevision), { session, exp } = newSession();
  return { session, revision: base.revision, slots: slots.map(slot => {
    const draft = targetRevision !== null || Boolean(listing.draft.languages?.[slot.locale]);
    return { ...slot, draft, token: sign({ ...base, ...slot, draft, session, exp, type: 'preview' }) };
  }) };
}
function read(token) {
  const ticket = verify(token, 'preview');
  if (!inSlots(ticket)) fail('预览类型无效');
  return ticket;
}
function rendered(ticket, listing) {
  if (!same(ticket, { ...target(listing, ticket.actor, ticket.targetRevision), locale: ticket.locale, device: ticket.device }, KEYS)) fail('商品草稿已修改，请重新开始预览');
  return sign({ ...ticket, type: 'rendered' });
}
function approve(listing, actor, session, receipts, targetRevision = null, direct = false) {
  const current = target(listing, actor, targetRevision);
  if (direct) return { direct: true, slots: [] };
  return approveReceipts(session, receipts, {
    count: 6, countMessage: '必须确认全部六项预览', distinctMessage: '必须确认六种不同预览', mismatchMessage: '预览与当前商品草稿或账号不匹配',
    match: receipt => same(receipt, { ...current, locale: receipt.locale, device: receipt.device }, KEYS) && inSlots(receipt),
    slotKey: receipt => receipt.locale + ':' + receipt.device,
  });
}

module.exports = { start, read, rendered, approve };
