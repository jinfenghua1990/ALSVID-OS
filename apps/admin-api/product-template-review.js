'use strict';
const { createReview } = require('./preview-review');
const { sign, verify, fail, locales, slots, same, inSlots, approveReceipts, newSession } = createReview('product-template-review:');
const KEYS = ['id', 'path', 'revision', 'sourceLocale', 'actor', 'previewScope', 'productId'];

function scope(page, actor, context = {}) {
  if (!page || page.pageType !== 'product_template' || page.path !== '/products' || !locales.includes(page.locale) || !page.draft || !Number.isSafeInteger(page.revision) || !actor) fail('该商品模板没有可发布的草稿');
  const previewScope = context.previewScope;
  const productId = context.productId == null ? '' : String(context.productId);
  if (!context.directPublish && (!['listing', 'product'].includes(previewScope) || (previewScope === 'product' && (!productId || productId.length > 160)))) fail('商品模板预览范围无效');
  return { id: String(page.id), path: page.path, revision: page.revision, sourceLocale: page.locale, actor: String(actor), previewScope, productId };
}
function start(page, actor, context) {
  const target = scope(page, actor, context), { session, exp } = newSession();
  return { session, revision: target.revision, slots: slots.map(slot => {
    const draft = slot.locale === target.sourceLocale;
    return { ...slot, draft, token: sign({ ...target, ...slot, draft, session, exp, type: 'preview' }) };
  }) };
}
function read(token) {
  const value = verify(token, 'preview');
  if (!inSlots(value)) fail('预览类型无效');
  return value;
}
function rendered(ticket, page) {
  if (!same(ticket, scope(page, ticket.actor, ticket), KEYS)) fail('草稿已修改，请重新开始预览');
  return sign({ ...ticket, type: 'rendered' });
}
function approve(page, actor, session, receipts, context) {
  const target = scope(page, actor, context);
  if (context?.directPublish) return { direct: true, slots: [] };
  return approveReceipts(session, receipts, {
    count: 6, countMessage: '必须确认全部六项预览', distinctMessage: '必须确认六种不同预览',
    match: receipt => same(receipt, target, KEYS) && inSlots(receipt),
    slotKey: receipt => receipt.locale + ':' + receipt.device,
  });
}
function requireReviewedRelease(page, actor, input = {}) {
  if (page.pageType !== 'product_template' || page.path !== '/products') return null;
  if (!actor) fail('商品模板须由管理员发布');
  return approve(page, actor, input.session, input.receipts, { previewScope: input.previewScope, productId: input.productId, directPublish: input.directPublish === true });
}

module.exports = { start, read, rendered, approve, requireReviewedRelease };
