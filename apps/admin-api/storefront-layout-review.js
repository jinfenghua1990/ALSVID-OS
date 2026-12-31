'use strict';
const { createReview } = require('./preview-review');
const { sign, verify, fail, slots, inSlots, approveReceipts, newSession, secretConfigured } = createReview('storefront-layout-review:');
const sessions = new Map();

function start({ revision, actor, scope, candidate, published }) {
  const draftHtml = scope === 'en' || scope === 'de' ? candidate?.locales?.[scope]?.html : candidate?.html;
  if (!Number.isSafeInteger(revision) || revision < 0 || !actor || !['all', 'zh', 'en', 'de'].includes(scope) || !draftHtml) fail('首页草稿或发布范围无效');
  if (!secretConfigured()) fail('预览密钥尚未配置', 503);
  const { session, exp } = newSession();
  const draftLocales = scope === 'all' ? ['zh', ...Object.keys(candidate.locales)] : [scope];
  sessions.set(session, { revision, actor: String(actor), scope, exp, candidate, published });
  for (const [id, value] of sessions) if (Date.now() >= value.exp) sessions.delete(id);
  return { session, revision, scope, slots: slots.map(slot => { const draft = draftLocales.includes(slot.locale); return { ...slot, draft, token: sign({ ...slot, draft, session, revision, actor: String(actor), scope, exp, type: 'preview' }) }; }) };
}
function read(token) { const ticket = verify(token, 'preview'); if (!inSlots(ticket)) fail('预览类型无效'); const session = sessions.get(ticket.session); if (!session || session.revision !== ticket.revision || session.actor !== ticket.actor || session.scope !== ticket.scope || session.exp !== ticket.exp) fail('预览会话失效，请重新开始'); return { ticket, session }; }
function content(token) { const { ticket, session } = read(token); const data = ticket.draft ? session.candidate : session.published; const locale = ticket.locale === 'zh' ? null : data?.locales?.[ticket.locale]; const html = ticket.locale === 'zh' || !locale ? data?.html : locale.html; const css = ticket.locale === 'zh' || !locale ? data?.css : locale.css; if (!html) return fail('该语言没有可预览的内容'); return { html, css, confirmationToken: token, session: ticket.session, locale: ticket.locale, device: ticket.device, draft: ticket.draft, scope: ticket.scope, revision: ticket.revision }; }
function confirm(token) { const { ticket } = read(token); return { receipt: sign({ ...ticket, type: 'rendered' }), session: ticket.session, locale: ticket.locale, device: ticket.device }; }
function approve({ revision, actor, scope, candidate, session, receipts, directPublish }) {
  if (directPublish) { if (!Number.isSafeInteger(revision) || revision < 0 || !actor || !['all', 'zh', 'en', 'de'].includes(scope)) fail('首页草稿或发布范围无效'); return { direct: true, slots: [] }; }
  const current = sessions.get(session); if (!current || current.revision !== revision || current.actor !== String(actor) || current.scope !== scope) fail('审核会话与当前草稿或账号不匹配');
  const result = approveReceipts(session, receipts, {
    count: 6, countMessage: '必须确认全部六项预览', distinctMessage: '必须确认六种不同预览',
    match: receipt => receipt.revision === revision && receipt.actor === String(actor) && receipt.scope === scope && inSlots(receipt),
    slotKey: receipt => receipt.locale + ':' + receipt.device,
  });
  if (JSON.stringify(current.candidate) !== JSON.stringify(candidate)) fail('审核后的发布内容已变化，请重新预览');
  sessions.delete(session);
  return result;
}
module.exports = { start, read, content, confirm, approve };
