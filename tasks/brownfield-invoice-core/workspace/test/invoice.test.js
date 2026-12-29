import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateInvoice } from '../src/invoice.js';

const items = [
  { description: 'Pen', quantity: 2, unitPriceCents: 500 },
  { description: 'Notebook', quantity: 1, unitPriceCents: 2000 },
];

test('calculates subtotal and total without taxes', () => {
  assert.deepEqual(calculateInvoice(items), { subtotalCents: 3000, discountCents: 0, taxCents: 0, totalCents: 3000 });
});

test('applies percentage discount without tax', () => {
  assert.deepEqual(calculateInvoice(items, { discountPercent: 10 }), { subtotalCents: 3000, discountCents: 300, taxCents: 0, totalCents: 2700 });
});

test('applies tax without discount', () => {
  assert.deepEqual(calculateInvoice(items, { taxPercent: 10 }), { subtotalCents: 3000, discountCents: 0, taxCents: 300, totalCents: 3300 });
});

test('empty list returns zeros', () => {
  assert.deepEqual(calculateInvoice([]), { subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
});
