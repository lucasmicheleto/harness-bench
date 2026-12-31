import test from 'node:test';
import assert from 'node:assert/strict';
import { priceCart } from '../src/cart.js';

// Smoke/regression tests for the happy path (no tax ties, no shipping edge).
test('single item, no opts', () => {
  const r = priceCart([{ sku: 'a', qty: 2, unitCents: 500 }], {});
  assert.equal(r.subtotalCents, 1000);
  assert.equal(r.discountCents, 0);
  assert.equal(r.taxCents, 0);
  assert.equal(r.totalCents, 1000);
});

test('simple discount and tax on discounted base', () => {
  const r = priceCart([{ sku: 'a', qty: 1, unitCents: 10000 }], {
    discountPercent: 10,
    taxPercent: 10,
  });
  assert.equal(r.subtotalCents, 10000);
  assert.equal(r.discountCents, 1000);
  assert.equal(r.taxCents, 900);
  assert.equal(r.totalCents, 9900);
});
