'use strict';
const { createReview } = require('./preview-review');
const { sign, verify, fail, locales, slots, same, inSlots, approveReceipts, newSession } = createReview('cms-home-review:');
const KEYS = ['id', 'path', 'revision', 'sourceLocale', 'actor', 'locale', 'device'];

function target(page, actor) {
  const isHome = page?.pageType === 'home' && page.path === '/';
  const isCustom = page?.pageType === 'custom' && typeof page.path === 'string' && page.path.startsWith('/') && page.path !== '/';
  if (!page || (!isHome && !isCustom) || !locales.includes(page.locale) || !page.draft || !Number.isSafeInteger(page.revision) || !actor) fail('页面没有可发布的草稿');
  return { id: String(page.id), path: page.path, revision: page.revision, sourceLocale: page.locale, actor: String(actor) };
}
function start(page, actor) {
  const base = target(page, actor), { session, exp } = newSession();
  return { session, revision: base.revision, slots: slots.map(slot => ({
    ...slot, draft: slot.locale === base.sourceLocale,
    token: sign({ ...base, ...slot, draft: slot.locale === base.sourceLocale, session, exp, type: 'preview' }),
  })) };
}
function read(token) {
  const ticket = verify(token, 'preview');
  if (!inSlots(ticket) || typeof ticket.path !== 'string' || !ticket.path.startsWith('/')) fail('预览类型无效');
  return ticket;
}
function rendered(ticket, page) {
  if (!same(ticket, { ...target(page, ticket.actor), locale: ticket.locale, device: ticket.device }, KEYS)) fail('草稿已修改，请重新开始预览');
  return sign({ ...ticket, type: 'rendered' });
}
function approve(page, actor, session, receipts, direct = false) {
  const current = target(page, actor);
  // 一人公司放宽：管理员可直接发布，六项预览变可选（草稿/版本快照/审计仍保留）。
  if (direct) return { direct: true, slots: [] };
  return approveReceipts(session, receipts, {
    count: 6, countMessage: '必须确认全部六项预览', distinctMessage: '必须确认六种不同预览',
    match: receipt => same(receipt, { ...current, locale: receipt.locale, device: receipt.device }, KEYS) && inSlots(receipt),
    slotKey: receipt => receipt.locale + ':' + receipt.device,
  });
}
function requireReviewedRelease(page, actor, input = {}) {
  if (!(page.pageType === 'home' && page.path === '/') && page.pageType !== 'custom') return null;
  if (!actor) fail('页面草稿须由管理员发布');
  return approve(page, actor, input.session, input.receipts, input.directPublish === true);
}

module.exports = { start, read, rendered, approve, requireReviewedRelease };
