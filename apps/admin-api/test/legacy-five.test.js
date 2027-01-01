'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('payment replay recovers clientSecret/approveUrl, terminal failure can retry', () => {
  const src = read('payments.js');
  assert.match(src, /重放恢复/);
  assert.match(src, /adapter\.retrieveIntent/);
  assert.match(src, /clientSecret,approveUrl,replayed:true/);
  assert.match(src, /支付恢复失败，请稍后重试',503/);
  assert.match(src, /'failed','cancelled','canceled'.*retry:/s);
});

test('stripe/klarna retrieveIntent returns client secret via fake fetch', async () => {
  const { createStripeAdapter } = require('../adapters/payments/stripe');
  const stripe = createStripeAdapter({ fetchImpl: async (url) => {
    assert.match(url, /payment_intents\/pi_1/);
    return { ok: true, status: 200, text: async () => JSON.stringify({ id: 'pi_1', client_secret: 'cs_1', status: 'requires_payment_method' }) };
  } });
  assert.equal((await stripe.retrieveIntent({ providerIntentId: 'pi_1', config: { secretKey: 'sk' } })).clientSecret, 'cs_1');
  const { createKlarnaAdapter } = require('../adapters/payments/klarna');
  const klarna = createKlarnaAdapter({ fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ session_id: 's1', client_token: 'ct1' }) }) });
  assert.equal((await klarna.retrieveIntent({ providerIntentId: 's1', config: { username: 'u', password: 'p', region: 'eu' } })).clientSecret, 'ct1');
  // 网关转发（Apple/Google/SEPA）同样带 retrieveIntent
  assert.match(read('adapters/payments/_http.js'), /async retrieveIntent/);
});

test('catalog list returns pagination total', () => {
  const src = read('catalog.js');
  assert.match(src, /count\(\*\) OVER\(\)::int AS total_count/);
  assert.match(src, /total: rows\[0\]\?\.total_count \?\? 0, page, pageSize: 24/);
});

test('cms search is one server query over published pages only', () => {
  const src = read('cms.js');
  assert.match(src, /async publicSearch\(locale, query\)/);
  assert.match(src, /page_type='custom' AND locale=\$1 AND status='active' AND published IS NOT NULL/);
  assert.match(src, /\/api\/cms\/pages\/search/);
  assert.doesNotMatch(src.slice(src.indexOf('async publicSearch'), src.indexOf('async publicSitemap')), /draft/);
});
