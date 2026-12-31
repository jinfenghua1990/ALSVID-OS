'use strict';
// 预览审核令牌公共核心：此前 cms-home / product-template / shell /
// storefront-layout / storefront-listing 五个 review 模块各复制一份
// HMAC 签名、验签、槽位与回执汇总逻辑，现统一到这里。
// 各模块只保留自己的 target/scope 业务校验，并以不同 prefix 隔离签名域
// （prefix 与旧实现逐字一致，已签发令牌继续有效）。
const { createHmac, timingSafeEqual, randomBytes } = require('node:crypto');

const locales = ['zh', 'en', 'de'];
const devices = ['desktop', 'mobile'];
const slots = locales.flatMap(locale => devices.map(device => ({ locale, device })));
const secret = () => String(process.env.ALSVID_PREVIEW_SECRET || '').trim();

function fail(message, statusCode = 409) { throw Object.assign(new Error(message), { statusCode }); }
function secretConfigured() { return Buffer.byteLength(secret()) >= 32; }
function same(a, b, keys) { return keys.every(key => a[key] === b[key]); }
function inSlots(ticket) { return slots.some(slot => slot.locale === ticket.locale && slot.device === ticket.device); }

function createReview(prefix) {
  function signature(body) {
    if (!secretConfigured()) fail('预览密钥尚未配置', 503);
    return createHmac('sha256', secret()).update(prefix + body).digest('base64url');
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
  // 回执汇总：数量、session、业务匹配（match 回调）与槽位去重口径与旧实现一致，
  // 仅文案与槽位键由各模块传入。
  function approveReceipts(session, receipts, { count, countMessage, distinctMessage, mismatchMessage = '预览与当前草稿或账号不匹配', match, slotKey }) {
    if (typeof session !== 'string' || !Array.isArray(receipts) || receipts.length !== count) fail(countMessage);
    const seen = new Set();
    for (const token of receipts) {
      const receipt = verify(token, 'rendered');
      if (receipt.session !== session || !match(receipt)) fail(mismatchMessage);
      seen.add(slotKey(receipt));
    }
    if (seen.size !== count) fail(distinctMessage);
    return { session, slots: [...seen] };
  }
  function newSession() {
    return { session: randomBytes(16).toString('hex'), exp: Date.now() + 30 * 60 * 1000 };
  }
  return { sign, verify, fail, locales, devices, slots, same, inSlots, approveReceipts, newSession, secretConfigured };
}

module.exports = { createReview, locales, devices, slots, fail, secretConfigured };
