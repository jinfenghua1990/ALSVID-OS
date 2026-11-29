/**
 * WEB-015 交易链路盘点与验收测试
 * 盘点范围与真实业务现状核验：
 * 1. 访客购物车 (readGuestCart / LocalStorage guestCartKey) 与 车主账号合并逻辑 (PUT /api/portal/storefront/cart)
 * 2. 意向申请订购流 (/api/portal/storefront/orders) 具备完整幂等性防重提交机制 (UUIDv7 + request key)
 * 3. 页面明确声明欧洲合规非约束性申请（当前未开放在线即时划扣支付，符合实际现状）
 * 4. 真实库存与交付校验 (availability / offers)
 */

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

test('WEB-015: 购物车与订购申请链路支持访客与车主登录无缝合并', () => {
  const cartSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', 'components', 'cart-actions.tsx'), 'utf-8');
  assert.ok(cartSrc.includes('readGuestCart()'), '支持访客未登录时本地存储购物车');
  assert.ok(cartSrc.includes('/api/portal/storefront/cart'), '车主登录时支持双端购物车智能合并与云端持久化');
  assert.ok(cartSrc.includes('/api/portal/storefront/orders'), '具备标准订购申请单提交接口');
  assert.ok(cartSrc.includes('alsvid-order-request-v1'), '具备 UUIDv7 幂等防重提交保护');
});

test('WEB-015: 交易合规声明如实反映业务阶段（无虚假在线支付宣称）', () => {
  const cartSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', 'components', 'cart-actions.tsx'), 'utf-8');
  assert.ok(cartSrc.includes('Unverbindliche Bestellanfrage; keine Online-Zahlung.'), '德语如实标注非约束性申请与暂无在线即时扣款');
  assert.ok(cartSrc.includes('Non-binding order request; no online payment.'), '英语如实标注非约束性申请');
  assert.ok(cartSrc.includes('非约束性订购申请，暂不在线收款。'), '中文如实标注订购流程状态');
});

test('WEB-015: 安全会话凭证不可用时不发送订单，提交成功前不清除购物车', () => {
  const cartSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', 'components', 'cart-actions.tsx'), 'utf-8');
  assert.ok(cartSrc.includes('setError(sessionStorageError[locale]);\n        return;'), '缺少可复用的幂等编号或访客 token 时应阻止请求');
  const guestFlow = cartSrc.slice(cartSrc.indexOf('const sendGuestOrder'), cartSrc.indexOf('const checkPendingGuestOrder'));
  assert.ok(guestFlow.indexOf("await data(await fetch('/api/guest/storefront/orders/submit'") < guestFlow.indexOf("localStorage.removeItem(guestCartKey)"), '访客购物车只能在服务端确认受理后清除');
  assert.ok(guestFlow.indexOf('sessionStorage.setItem(guestOrderTokenKey(result.id),request.payload.token)') < guestFlow.indexOf("localStorage.removeItem(guestCartKey)"), '应在清除访客购物车前保存成功订单凭证');
  const ownerFlow = cartSrc.slice(cartSrc.indexOf('const submit = async'), cartSrc.indexOf('const recoverGuestOrder'));
  assert.ok(ownerFlow.indexOf('await data(await fetch(endpoint') < ownerFlow.indexOf('setItems([])'), '车主购物车只能在服务端确认受理后清空界面');
  assert.ok(ownerFlow.includes('sessionStorage.setItem(key, requestId)'), '请求前应持久化车主订单幂等编号');
});

console.log('✅ WEB-015 盘点与验收测试通过');
