import test from 'node:test';
import assert from 'node:assert/strict';
import { purchaseSubtotal, skuAvailability } from '../src/lib/purchase-quote.ts';

const line = (unitPrice, quantity, currency = 'EUR') => ({ offer: { unitPrice, currency }, quantity });

test('combines vehicle and accessory prices in integer cents', () => {
  assert.equal(purchaseSubtotal([line('1200', 2), line('49.95', 2), line('0.1', 3)], 'EUR'), 250020);
  for (const invalid of [line('1.005', 1), line('0.00', 1), line('1.00', 1.5), line('1.00', 101), line('1.00', 1, 'CNY')]) {
    assert.equal(purchaseSubtotal([line('1200', 2), invalid], 'EUR'), null);
  }
});

test('variant availability never inherits stock from another SKU', () => {
  const stock = { available: true, items: [{ sku: 'BASKET', available: false }, { sku: 'LOCK', available: true }] };
  assert.equal(skuAvailability(stock, 'BASKET'), false);
  assert.equal(skuAvailability(stock, 'LOCK'), true);
  assert.equal(skuAvailability(stock, 'LIGHT'), undefined);
  assert.equal(skuAvailability({ available: null }, 'LIGHT'), null);
});
