'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const payments = require('../payments');
const { uuidv7 } = require('../uuidv7');

function setup(t, status = 'succeeded', provider = 'stripe') {
  const intent = { id: uuidv7(), order_id: uuidv7(), provider, amount_minor: 100, status: 'succeeded', metadata: {} };
  const input = { refundId: uuidv7(), cancelRefund: true, amountMinor: 100, reason: 'cancel', verified: true };
  const state = { calls: 0, prior: null, intent, input, released: 0, tx: false };
  const result = row => ({ rows: row ? [row] : [] });
  async function query(sql, args) {
    if (sql.includes('ORDER BY updated_at,id LIMIT 20')) return result({ id: intent.id, provider,
      request: state.snapshot || intent.metadata.refundInFlight });
    if (sql === 'BEGIN') state.tx = true;
    else if (['COMMIT', 'ROLLBACK'].includes(sql)) state.tx = false;
    else if (sql.includes('pg_advisory_xact_lock')) assert.ok(state.tx);
    else if (sql.includes('FROM payment_intents WHERE id')) return result(intent);
    else if (sql.includes('FROM storefront_orders')) return result({ status: 'cancelled' });
    else if (sql.includes('AS paid')) return result({ paid: 200, refunded: 100 });
    else if (sql.includes('AS reversed')) return result(state.prior);
    else if (sql.includes('AS request')) return result(intent.metadata.refundInFlight && { id: intent.id, request: intent.metadata.refundInFlight });
    else if (sql.includes('starts_with')) return result(state.legacy);
    else if (sql.includes('AS refunded')) return result({ refunded: 0 });
    else if (sql.includes('SELECT config')) return result({ config: {} });
    else if (sql.includes('jsonb_set')) {
      assert.deepEqual(intent.metadata.refundInFlight, JSON.parse(args[2]));
      intent.metadata.refundInFlight = JSON.parse(args[1]);
      return { rowCount: 1 };
    }
    else if (sql.includes('onlineRefundIds')) {
      intent.metadata.onlineRefundIds = JSON.parse(args[1]);
      delete intent.metadata.refundInFlight;
      if (state.prior.amount_minor === intent.amount_minor) intent.status = 'refunded';
    } else if (sql.includes('jsonb_build_object')) intent.metadata.refundInFlight = JSON.parse(args[1]);
    else if (sql.includes("metadata=metadata-'refundInFlight'")) delete intent.metadata.refundInFlight;
    else assert.fail(sql);
    return result();
  }
  payments.setPool({ query, connect: async () => ({ query, release() { state.released++; } }) });
  payments.setOrderStore({ async recordCancelRefund(order_id, row) {
    if (state.failLedger) throw Error('ledger unavailable');
    state.prior = { ...row, order_id, return_id: null, amount_minor: Number(row.amount) * 100 };
  } });
  t.mock.method(payments.ADAPTERS[provider], 'refund', async request => {
    assert.equal(state.tx, false);
    assert.equal(intent.metadata.refundInFlight.refundId, request.idempotencyKey);
    state.calls++;
    if (status instanceof Error) throw status;
    return { status, refundId: 'channel-1' };
  });
  t.after(() => { payments.setPool(null); payments.setOrderStore(null); });
  state.run = changes => payments.refund(provider, intent.id, { ...input, ...changes });
  return state;
}

test('full refund replays only for the original settlement, including after intent closure', async t => {
  const s = setup(t);
  await s.run();
  assert.equal(s.intent.status, 'refunded');
  assert.equal((await s.run()).replayed, true);
  await assert.rejects(s.run({ amountMinor: 50 }), /不匹配/);
  s.prior.reversed = true;
  await assert.rejects(s.run(), /冲销/);
  s.prior.reversed = false;
  s.prior.order_id = uuidv7();
  await assert.rejects(s.run(), /不匹配/);
  assert.equal(s.calls, 1);
  assert.equal(s.released, 5);
});

test('legacy refund replays when the original intent can be identified', async t => {
  const s = setup(t);
  await s.run();
  delete s.intent.metadata.onlineRefundIds;
  await assert.rejects(s.run(), /不匹配/);
  s.legacy = { id: s.input.refundId };
  assert.equal((await s.run()).replayed, true);
  assert.equal(s.calls, 1);
});

for (const status of ['PENDING', '', new Error('timeout')]) {
  test('unconfirmed PayPal refund blocks replacement ID: ' + String(status), async t => {
    const s = setup(t, status, 'paypal');
    await assert.rejects(s.run(), /尚未确认|timeout/);
    await assert.rejects(s.run({ refundId: uuidv7() }), /未确认退款/);
    await assert.rejects(s.run(), /待核对/);
    assert.equal(s.calls, 1);
    assert.equal(s.prior, null);
    assert.equal(s.intent.status, 'succeeded');
  });
}
test('definitive failure does not settle or keep a pending reservation', async t => {
  const s = setup(t, 'failed');
  await assert.rejects(s.run(), /未入账/);
  assert.equal(s.prior, null);
  assert.equal(s.intent.metadata.refundInFlight, undefined);
});

for (const provider of ['paypal', 'stripe']) {
  test(provider + ' pending refund reconciles after 15 minutes without another payout', async t => {
    const s = setup(t, 'pending', provider);
    await assert.rejects(s.run(), /尚未确认/);
    const pending = s.intent.metadata.refundInFlight;
    pending.lastAttempt = pending.startedAt = Date.now() - 3600000;
    const lookup = t.mock.method(payments.ADAPTERS[provider], 'retrieveRefund', async params => {
      assert.equal(params.providerRefundId, 'channel-1');
      return { refundId: 'channel-1', status: provider === 'paypal' ? 'COMPLETED' : 'succeeded' };
    });
    assert.equal((await s.run()).ok, true);
    assert.equal((await s.run()).replayed, true);
    assert.equal(lookup.mock.callCount(), 1);
    assert.equal(s.calls, 1);
  });
}

test('local settlement failure retains channel reference and rejects a different refund', async t => {
  const s = setup(t);
  s.failLedger = true;
  await assert.rejects(s.run(), /ledger unavailable/);
  s.failLedger = false;
  s.intent.metadata.refundInFlight.lastAttempt -= 60000;
  t.mock.method(payments.ADAPTERS.stripe, 'retrieveRefund', async () => ({ refundId: 'other', status: 'succeeded' }));
  await assert.rejects(s.run(), /单号不匹配/);
  assert.equal(s.prior, null);
  assert.equal(s.calls, 1);
  assert.equal(s.intent.metadata.refundInFlight.providerRefundId, 'channel-1');
});

test('unknown dispatch outcome without a reference stays blocked after 15 minutes', async t => {
  const s = setup(t, Error('timeout'));
  await assert.rejects(s.run(), /timeout/);
  const pending = s.intent.metadata.refundInFlight;
  pending.lastAttempt = pending.startedAt = Date.now() - 3600000;
  await assert.rejects(s.run(), /人工对账/);
  assert.equal(s.calls, 1);
});

test('worker reconciles a known refund without initiating a second payout', async t => {
  const s = setup(t, 'pending');
  await assert.rejects(s.run(), /尚未确认/);
  const pending = s.intent.metadata.refundInFlight;
  pending.lastAttempt -= 61000;
  const lookup = t.mock.method(payments.ADAPTERS.stripe, 'retrieveRefund', async () =>
    ({ refundId: 'channel-1', status: 'succeeded' }));
  assert.equal((await payments.reconcileRefunds()).settled, 1);
  assert.equal(s.calls, 1);
  assert.equal(lookup.mock.callCount(), 1);
  assert.equal(s.intent.status, 'refunded');
});

test('stale worker snapshot cannot dispatch a new refund', async t => {
  const s = setup(t, 'pending');
  await assert.rejects(s.run(), /尚未确认/);
  s.snapshot = s.intent.metadata.refundInFlight;
  delete s.intent.metadata.refundInFlight;
  const errors = [];
  assert.equal((await payments.reconcileRefunds(info => errors.push(info))).errors, 1);
  assert.equal(errors[0].status, 409);
  assert.equal(s.calls, 1);
  assert.equal(s.prior, null);
});

test('automatic checks skip unknown dispatch outcomes and leave them for review', async t => {
  const s = setup(t, Error('timeout'));
  await assert.rejects(s.run(), /timeout/);
  s.intent.metadata.refundInFlight.lastAttempt -= 61000;
  const lookup = t.mock.method(payments.ADAPTERS.stripe, 'retrieveRefund', async () => assert.fail('unexpected query'));
  assert.equal((await payments.reconcileRefunds()).settled, 0);
  assert.equal(lookup.mock.callCount(), 0);
  assert.equal(s.calls, 1);
  assert.equal(s.prior, null);
});
