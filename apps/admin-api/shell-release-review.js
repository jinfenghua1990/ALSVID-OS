'use strict';
const { createReview } = require('./preview-review');
const { sign, verify, fail, locales, devices, same, approveReceipts, newSession } = createReview('shell-review:');
const contexts = ['home', 'product', 'cart'];
const slots = contexts.flatMap(context => locales.flatMap(locale => devices.map(device => ({ locale, device, context }))));
const matchesSlot = ticket => slots.some(slot => slot.locale === ticket.locale && slot.device === ticket.device && slot.context === ticket.context);
const KEYS = ['id', 'path', 'revision', 'sourceLocale', 'actor'];
const PATHS = ['/site-shell/announcement', '/site-shell/header', '/site-shell/footer'];

function scope(page, actor) {
  if (!page || page.pageType !== 'shared_module' || !PATHS.includes(page.path) || !['active', 'disabled'].includes(page.status) || !page.draft?.siteShell || !locales.includes(page.locale) || !Number.isSafeInteger(page.revision) || !actor) fail('该模块没有可发布的公共草稿');
  return { id: page.id, path: page.path, revision: page.revision, sourceLocale: page.locale, actor: String(actor) };
}
function start(page, actor) {
  const target = scope(page, actor), { session, exp } = newSession();
  return { session, revision: target.revision, slots: slots.map(slot => ({ ...slot, token: sign({ ...target, ...slot, session, exp, type: 'preview' }), draft: slot.locale === target.sourceLocale })) };
}
function read(token) { const value = verify(token, 'preview'); if (!matchesSlot(value)) fail('预览类型无效'); return value; }
function rendered(ticket, page) {
  if (!matchesSlot(ticket) || !same(ticket, scope(page, ticket.actor), KEYS)) fail('草稿已修改，请重新开始预览');
  return sign({ ...ticket, type: 'rendered' });
}
function approve(page, actor, session, receipts, direct = false) {
  const target = scope(page, actor);
  if (direct) return { direct: true, slots: [] };
  return approveReceipts(session, receipts, {
    count: slots.length, countMessage: '必须确认首页、商品详情与购物车的全部十八项预览', distinctMessage: '每个页面、语言和设备都必须独立确认',
    match: receipt => same(receipt, target, KEYS) && matchesSlot(receipt),
    slotKey: receipt => receipt.context + ':' + receipt.locale + ':' + receipt.device,
  });
}
function requireReviewedRelease(page, actor, input = {}) {
  if (PATHS.includes(page.path) && !actor) fail('公共模块须由管理员发布');
  return actor ? approve(page, actor, input.session, input.receipts, input.directPublish === true) : null;
}
module.exports = { start, read, rendered, approve, requireReviewedRelease };
