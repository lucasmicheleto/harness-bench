import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateShipping } from '../src/shipping.js';

test('free shipping when total reaches the threshold', () => {
  assert.deepEqual(calculateShipping({ totalCents: 10000, subtotalCents: 10000 }, { freeShippingThresholdCents: 10000, flatRateCents: 1500 }), { shippingCents: 0 });
});

test('charges flat rate below the threshold', () => {
  assert.deepEqual(calculateShipping({ totalCents: 9000, subtotalCents: 9000 }, { freeShippingThresholdCents: 10000, flatRateCents: 1500 }), { shippingCents: 1500 });
});

test('no threshold configured charges flat rate', () => {
  assert.deepEqual(calculateShipping({ totalCents: 50000, subtotalCents: 50000 }, { flatRateCents: 800 }), { shippingCents: 800 });
});
