'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const fakePool = {
  async query(sql) {
    if (sql.includes('finance_fx_rates')) return { rows: [] };
    if (sql.includes('count(*) FILTER')) return { rows: [{ closed: 2, total: 5 }] };
    if (sql.includes('finance_v_obligations')) return { rows: [
      { id: 'a', obligation_number: 'AR-1', direction: 'AR', currency: 'EUR', original_amount: '100', outstanding_amount: '100', due_date: null, settlement_status: 'OPEN', partner_name: '客户甲' },
      { id: 'b', obligation_number: 'AR-2', direction: 'AR', currency: 'CNY', original_amount: '50', outstanding_amount: '50', due_date: '2027-03-01', settlement_status: 'OPEN', partner_name: '客户乙' },
    ] };
    return { rows: [] };
  },
  async end() {},
};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent?.filename === path.resolve(__dirname, '../finance.js') && request === './db-pool') return { createPool: () => fakePool };
  return originalLoad.apply(this, arguments);
};
const { createFinanceStore } = require('../finance');
Module._load = originalLoad;
const store = createFinanceStore('unused');

test('账龄：无到期日单独成档，不冒充未到期安全档', async () => {
  const r = await store.aging({ asOf: '2027-01-01' });
  const buckets = Object.fromEntries(r.receivable.buckets.map(b => [b.key, b]));
  assert.equal(buckets.NO_DUE_DATE.count, 1);
  assert.equal(buckets.NO_DUE_DATE.amount, 785);
  assert.equal(buckets.NOT_DUE.count, 1);
  assert.equal(r.receivable.noDueDateCount, 1);
  assert.equal(r.receivable.rows.find(x => x.id === 'a').bucket, 'NO_DUE_DATE');
  assert.equal(r.closedCount, 2);
});
