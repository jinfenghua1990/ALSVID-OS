'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { hmacSha256Hex } = require('../adapters/payments/_http');
const { createStripeAdapter, verifyStripeWebhook } = require('../adapters/payments/stripe');
const { createPayPalAdapter } = require('../adapters/payments/paypal');
const { createApplePayAdapter } = require('../adapters/payments/apple-pay');
const { createGooglePayAdapter } = require('../adapters/payments/google-pay');
const { createKlarnaAdapter } = require('../adapters/payments/klarna');
const { createSepaAdapter, isValidIban, isValidCreditorId } = require('../adapters/payments/sepa');
const payments = require('../payments');
const { uuidv7 } = require('../uuidv7');

test('all 6 payment adapters are registered (none NOT_IMPLEMENTED)', () => {
  for (const meta of payments.PROVIDERS) {
    assert.ok(payments.ADAPTERS[meta.provider], `missing adapter for ${meta.provider}`);
    assert.equal(typeof payments.ADAPTERS[meta.provider].createIntent, 'function');
    assert.equal(typeof payments.ADAPTERS[meta.provider].confirmWebhook, 'function');
    assert.equal(typeof payments.ADAPTERS[meta.provider].refund, 'function');
  }
});

test('Stripe adapter: createIntent, verifyConfig, refund and HMAC rawBody webhook verify', async () => {
  const calls = [];
  const adapter = createStripeAdapter({
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init.method, body: init.body });
      if (url.endsWith('/v1/balance')) return { ok: true, status: 200, text: async () => '{}' };
      if (url.endsWith('/v1/payment_intents')) return { ok: true, status: 200, text: async () => JSON.stringify({ id: 'pi_test_1', client_secret: 'cs_test_1', status: 'requires_payment_method' }) };
      if (url.endsWith('/v1/refunds')) return { ok: true, status: 200, text: async () => JSON.stringify({ id: 're_test_1', status: 'succeeded' }) };
      throw new Error('unexpected url ' + url);
    },
  });
  const cfg = { secretKey: 'sk_test_123', webhookSecret: 'whsec_test_123' };
  const okCfg = await adapter.verifyConfig(cfg);
  assert.equal(okCfg.ok, true);

  const intent = await adapter.createIntent({ orderId: '01950000-0000-7000-8000-000000000001', amountMinor: 249900, currency: 'EUR', config: cfg, idempotencyKey: 'k1' });
  assert.equal(intent.providerIntentId, 'pi_test_1');
  assert.equal(intent.clientSecret, 'cs_test_1');

  const payload = { id: 'evt_1', type: 'payment_intent.succeeded', data: { object: { id: 'pi_test_1', amount_received: 249900, currency: 'eur' } } };
  const rawBody = Buffer.from(JSON.stringify(payload), 'utf8');
  const nowSec = 1700000000;
  const sig = hmacSha256Hex(cfg.webhookSecret, `${nowSec}.${rawBody.toString('utf8')}`);
  const parsed = verifyStripeWebhook({ payload, rawBody, headers: { 'stripe-signature': `t=${nowSec},v1=${sig}` }, config: cfg, nowSec });
  assert.equal(parsed.eventId, 'evt_1');
  assert.equal(parsed.status, 'succeeded');
  assert.equal(parsed.amountMinor, 249900);
  assert.equal(parsed.currency, 'EUR');

  assert.throws(() => verifyStripeWebhook({ payload, rawBody: Buffer.from('tampered'), headers: { 'stripe-signature': `t=${nowSec},v1=${sig}` }, config: cfg, nowSec }), /签名验证失败/);
  assert.throws(() => verifyStripeWebhook({ payload, rawBody, headers: { 'stripe-signature': `t=${nowSec - 1000},v1=${sig}` }, config: cfg, nowSec }), /时间戳已过期/);

  const ref = await adapter.refund({ providerIntentId: 'pi_test_1', amountMinor: 10000, reason: 'return', config: cfg, idempotencyKey: 'rf1' });
  assert.equal(ref.refundId, 're_test_1');
  assert.equal(calls.length, 3);
});

test('PayPal adapter verifies webhook fail-closed and parses capture + refund', async () => {
  const adapter = createPayPalAdapter({
    fetchImpl: async (url, init) => {
      if (url.endsWith('/v1/oauth2/token')) return { ok: true, status: 200, text: async () => JSON.stringify({ access_token: 'tok_1' }) };
      if (url.endsWith('/v2/checkout/orders')) return { ok: true, status: 201, text: async () => JSON.stringify({ id: 'PP_ORD_1', status: 'CREATED', links: [{ rel: 'approve', href: 'https://paypal.test/approve' }] }) };
      if (url.endsWith('/v1/notifications/verify-webhook-signature')) {
        const body = JSON.parse(init.body);
        const good = body.transmission_sig === 'valid-sig';
        return { ok: true, status: 200, text: async () => JSON.stringify({ verification_status: good ? 'SUCCESS' : 'FAILURE' }) };
      }
      if (url.endsWith('/refund')) return { ok: true, status: 201, text: async () => JSON.stringify({ id: 'PP_REF_1', status: 'COMPLETED' }) };
      throw new Error('unexpected url ' + url);
    },
  });
  const cfg = { clientId: 'cid', clientSecret: 'csec', webhookId: 'wh_1', environment: 'sandbox' };
  const intent = await adapter.createIntent({ orderId: 'o1', amountMinor: 199900, currency: 'EUR', config: cfg });
  assert.equal(intent.approveUrl, 'https://paypal.test/approve');

  const baseHeaders = { 'paypal-transmission-id': 't1', 'paypal-transmission-time': '2026-11-29T00:00:00Z', 'paypal-cert-url': 'https://cert', 'paypal-auth-algo': 'SHA256', 'paypal-transmission-sig': 'valid-sig' };
  const parsed = await adapter.confirmWebhook({
    headers: baseHeaders, config: cfg,
    payload: { id: 'WH-1', event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { id: 'CAP-1', amount: { value: '1999.00', currency_code: 'EUR' }, supplementary_data: { related_ids: { order_id: 'PP_ORD_1' } } } },
  });
  assert.equal(parsed.providerIntentId, 'PP_ORD_1');
  assert.equal(parsed.captureId, 'CAP-1');
  assert.equal(parsed.amountMinor, 199900);

  await assert.rejects(() => adapter.confirmWebhook({ headers: { ...baseHeaders, 'paypal-transmission-sig': 'bad' }, config: cfg, payload: {} }), /验证未通过/);

  const ref = await adapter.refund({ captureId: 'CAP-1', amountMinor: 199900, currency: 'EUR', reason: 'cancel', config: cfg });
  assert.equal(ref.refundId, 'PP_REF_1');
});

test('Apple Pay, Google Pay, Klarna & SEPA validations enforce gateway and IBAN rules', async () => {
  assert.equal(isValidIban('DE89370400440532013000'), true);
  assert.equal(isValidIban('DE89370400440532013001'), false);
  assert.equal(isValidCreditorId('DE98ZZZ09999999999'), true);
  assert.equal(isValidCreditorId('BAD'), false);

  const ap = createApplePayAdapter();
  const apCheck = await ap.verifyConfig({ merchantId: 'merchant.test', paymentProcessingCertificate: 'cert' });
  assert.equal(apCheck.ok, false);

  const gp = createGooglePayAdapter();
  const gpCheck = await gp.verifyConfig({ merchantId: 'm1', gateway: 'other' });
  assert.equal(gpCheck.ok, false);

  const sepa = createSepaAdapter();
  await assert.rejects(() => sepa.createIntent({ orderId: 'o1', amountMinor: 1000, currency: 'CNY', config: { creditorId: 'DE98ZZZ09999999999', iban: 'DE89370400440532013000', gatewaySecretKey: 'sk' } }), /EUR/);

  const klarna = createKlarnaAdapter({
    fetchImpl: async (url) => {
      if (url.includes('/payments/v1/sessions/0000')) return { ok: false, status: 404, text: async () => '' };
      if (url.endsWith('/payments/v1/sessions')) return { ok: true, status: 200, text: async () => JSON.stringify({ session_id: 'ks_1', client_token: 'kt_1' }) };
      return { ok: true, status: 200, text: async () => '{}' };
    },
  });
  const kTest = await klarna.verifyConfig({ username: 'u', password: 'p', region: 'eu', sandbox: true });
  assert.equal(kTest.ok, true);
  const kIntent = await klarna.createIntent({ orderId: '01950000-0000-7000-8000-000000000002', amountMinor: 50000, currency: 'EUR', config: { username: 'u', password: 'p', region: 'eu' } });
  assert.equal(kIntent.providerIntentId, 'ks_1');
});

test('payments.listPublicMethods exposes only READY methods without secrets; payments.refund fails closed when unapproved', async () => {
  const originalPool = payments.getPool;
  void originalPool;
  const mockPool = {
    async query(sql) {
      if (sql.includes('FROM payment_providers')) {
        return {
          rows: [
            { provider: 'stripe', display_name: 'Stripe', priority: 'P0', enabled: true, adapter_status: 'READY', credential_hint: '····1234' },
            { provider: 'paypal', display_name: 'PayPal', priority: 'P0', enabled: false, adapter_status: 'DISABLED', credential_hint: '····5678' },
          ],
        };
      }
      if (sql.includes('FROM payment_intents')) return { rows: [] };
      return { rows: [], rowCount: 0 };
    },
  };
  payments.setPool(mockPool);
  try {
    const pub = await payments.listPublicMethods();
    assert.equal(pub.methods.length, 1);
    assert.equal(pub.methods[0].provider, 'stripe');
    assert.equal(pub.methods[0].credentialHint, undefined);

    await assert.rejects(() => payments.refund('stripe', uuidv7(), { refundId: uuidv7(), returnId: uuidv7(), amountMinor: 100, reason: 'test', verified: true }), /订单服务未就绪|支付意图不存在/);
  } finally {
    payments.setPool(null);
  }
});

test('Stripe and forwarded wallets verify the original payment, amount and currency on GET', async () => {
  const fetchImpl = async (url, init) => {
    assert.equal(init.method, 'GET');
    assert.ok(url.endsWith('/v1/refunds/re_1'));
    const data = { id: 're_1', payment_intent: 'pi_1', amount: 100, currency: 'eur', status: 'succeeded' };
    return { ok: true, status: 200, text: async () => JSON.stringify(data) };
  };
  for (const create of [createStripeAdapter, createGooglePayAdapter, createApplePayAdapter, createSepaAdapter]) {
    const adapter = create({ fetchImpl });
    const params = { providerRefundId: 're_1', providerIntentId: 'pi_1', amountMinor: 100, currency: 'EUR', config: { secretKey: 'test' } };
    assert.equal((await adapter.retrieveRefund(params)).status, 'succeeded');
    for (const change of [{ providerIntentId: 'pi_other' }, { amountMinor: 101 }, { currency: 'USD' }]) {
      await assert.rejects(adapter.retrieveRefund({ ...params, ...change }), /不匹配/);
    }
  }
});

test('PayPal refund lookup verifies capture link and currency before settlement', async () => {
  const adapter = createPayPalAdapter({ fetchImpl: async (url, init) => {
    const token = url.endsWith('/oauth2/token');
    if (!token) {
      assert.equal(init.method, 'GET');
      assert.ok(url.endsWith('/v2/payments/refunds/r1'));
    }
    const data = token ? { access_token: 'test' } : { id: 'r1', status: 'COMPLETED',
      amount: { value: '1.00', currency_code: 'EUR' },
      links: [{ rel: 'up', href: 'https://api-m.sandbox.paypal.com/v2/payments/captures/c1' }] };
    return { ok: true, status: 200, text: async () => JSON.stringify(data) };
  } });
  const params = { providerRefundId: 'r1', captureId: 'c1', amountMinor: 100, currency: 'EUR', config: { clientId: 'test', clientSecret: 'test' } };
  assert.equal((await adapter.retrieveRefund(params)).status, 'COMPLETED');
  for (const change of [{ captureId: 'other' }, { amountMinor: 200 }, { currency: 'USD' }]) {
    await assert.rejects(adapter.retrieveRefund({ ...params, ...change }), /不匹配/);
  }
});
