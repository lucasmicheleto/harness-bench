import path from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

function eq(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

function deepEq(actual, expected, label) {
  try {
    assert.deepStrictEqual(actual, expected);
  } catch (err) {
    throw new Error(`${label}: ${err.message}`);
  }
}

function throwsRange(fn, pattern, label) {
  let err = null;
  try { fn(); } catch (e) { err = e; }
  if (!err) throw new Error(`${label}: did not throw`);
  if (!(err instanceof RangeError)) throw new Error(`${label}: expected RangeError, received ${err.name}`);
  if (pattern && !pattern.test(err.message)) throw new Error(`${label}: message ${JSON.stringify(err.message)} does not contain ${pattern}`);
}

async function load(workspace) {
  const stamp = `${Date.now()}-${Math.random()}`;
  const imp = async (rel) => import(`${pathToFileURL(path.join(workspace, rel)).href}?t=${stamp}`);
  const money = await imp('src/money.js');
  const invoice = await imp('src/invoice.js');
  const shipping = await imp('src/shipping.js');
  for (const [name, fn] of [
    ['src/money.js roundHalfUp', money.roundHalfUp],
    ['src/money.js formatBRL', money.formatBRL],
    ['src/invoice.js calculateInvoice', invoice.calculateInvoice],
    ['src/shipping.js calculateShipping', shipping.calculateShipping],
  ]) {
    if (typeof fn !== 'function') throw new Error(`${name} must be an exported function`);
  }
  return { money, invoice, shipping };
}

export default {
  checks: [
    {
      name: 'regression: basic cases remain correct',
      weight: 1,
      run: async ({ workspace }) => {
        const { invoice } = await load(workspace);
        const items = [
          { description: 'Pen', quantity: 2, unitPriceCents: 500 },
          { description: 'Notebook', quantity: 1, unitPriceCents: 2000 },
        ];
        deepEq(invoice.calculateInvoice(items), { subtotalCents: 3000, discountCents: 0, taxCents: 0, totalCents: 3000 }, 'without taxes');
        deepEq(invoice.calculateInvoice(items, { discountPercent: 10 }), { subtotalCents: 3000, discountCents: 300, taxCents: 0, totalCents: 2700 }, 'discount without tax');
        deepEq(invoice.calculateInvoice(items, { taxPercent: 10 }), { subtotalCents: 3000, discountCents: 0, taxCents: 300, totalCents: 3300 }, 'tax without discount');
        deepEq(invoice.calculateInvoice([]), { subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 }, 'empty list');
      },
    },
    {
      name: 'tax applies to subtotal minus discount',
      weight: 2,
      run: async ({ workspace }) => {
        const { invoice } = await load(workspace);
        const big = [{ description: 'Item', quantity: 1, unitPriceCents: 10000 }];
        deepEq(invoice.calculateInvoice(big, { discountPercent: 10, taxPercent: 10 }), { subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 }, 'subtotal 10000');
        const small = [{ description: 'X', quantity: 3, unitPriceCents: 1000 }];
        deepEq(invoice.calculateInvoice(small, { discountPercent: 10, taxPercent: 10 }), { subtotalCents: 3000, discountCents: 300, taxCents: 270, totalCents: 2970 }, 'subtotal 3000');
      },
    },
    {
      name: 'maxDiscountCents caps the discount and the tax base',
      weight: 2,
      run: async ({ workspace }) => {
        const { invoice } = await load(workspace);
        const big = [{ description: 'Item', quantity: 1, unitPriceCents: 10000 }];
        deepEq(invoice.calculateInvoice(big, { discountPercent: 50, maxDiscountCents: 2000, taxPercent: 10 }), { subtotalCents: 10000, discountCents: 2000, taxCents: 800, totalCents: 8800 }, 'cap reached');
        deepEq(invoice.calculateInvoice(big, { discountPercent: 10, maxDiscountCents: 5000, taxPercent: 10 }), { subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 }, 'cap larger than discount');
        deepEq(invoice.calculateInvoice(big, { discountPercent: 50, maxDiscountCents: 0, taxPercent: 10 }), { subtotalCents: 10000, discountCents: 0, taxCents: 1000, totalCents: 11000 }, 'zero cap');
      },
    },
    {
      name: 'quantity validation throws RangeError',
      weight: 2,
      run: async ({ workspace }) => {
        const { invoice } = await load(workspace);
        for (const bad of [0, -1, 1.5, '2', NaN, Infinity]) {
          throwsRange(() => invoice.calculateInvoice([{ description: 'x', quantity: bad, unitPriceCents: 100 }]), /quantity/i, `quantity=${String(bad)}`);
        }
      },
    },
    {
      name: 'unitPriceCents validation throws RangeError',
      weight: 2,
      run: async ({ workspace }) => {
        const { invoice } = await load(workspace);
        for (const bad of [-1, 1.5, '100', NaN, Infinity]) {
          throwsRange(() => invoice.calculateInvoice([{ description: 'x', quantity: 1, unitPriceCents: bad }]), /unitPriceCents/i, `unitPriceCents=${String(bad)}`);
        }
        deepEq(invoice.calculateInvoice([{ description: 'x', quantity: 2, unitPriceCents: 0 }]), { subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 }, 'unitPriceCents zero is valid');
      },
    },
    {
      name: 'calculateInvoice does not mutate items',
      weight: 1,
      run: async ({ workspace }) => {
        const { invoice } = await load(workspace);
        const items = Object.freeze([
          Object.freeze({ description: 'A', quantity: 2, unitPriceCents: 500 }),
          Object.freeze({ description: 'B', quantity: 1, unitPriceCents: 2000 }),
        ]);
        const snapshot = JSON.stringify(items);
        invoice.calculateInvoice(items, { discountPercent: 10, taxPercent: 10, maxDiscountCents: 1000 });
        eq(JSON.stringify(items), snapshot, 'items after call');
      },
    },
    {
      name: 'free shipping compares totalCents with the threshold',
      weight: 2,
      run: async ({ workspace }) => {
        const { shipping } = await load(workspace);
        deepEq(shipping.calculateShipping({ totalCents: 8000, subtotalCents: 10000 }, { freeShippingThresholdCents: 9000, flatRateCents: 1500 }), { shippingCents: 1500 }, 'total below threshold despite subtotal above');
        deepEq(shipping.calculateShipping({ totalCents: 9000, subtotalCents: 10000 }, { freeShippingThresholdCents: 9000, flatRateCents: 1500 }), { shippingCents: 0 }, 'total equal to threshold');
        deepEq(shipping.calculateShipping({ totalCents: 10000, subtotalCents: 10000 }, { freeShippingThresholdCents: 10000, flatRateCents: 1500 }), { shippingCents: 0 }, 'total reaches threshold');
        deepEq(shipping.calculateShipping({ totalCents: 9000, subtotalCents: 9000 }, { freeShippingThresholdCents: 10000, flatRateCents: 1500 }), { shippingCents: 1500 }, 'total below threshold');
        deepEq(shipping.calculateShipping({ totalCents: 50000, subtotalCents: 50000 }, { flatRateCents: 800 }), { shippingCents: 800 }, 'no threshold');
      },
    },
    {
      name: 'formatBRL in the R$ 1.234,56 standard',
      weight: 2,
      run: async ({ workspace }) => {
        const { money } = await load(workspace);
        eq(money.formatBRL(0), 'R$ 0,00', 'zero');
        eq(money.formatBRL(5), 'R$ 0,05', 'five cents');
        eq(money.formatBRL(123456), 'R$ 1.234,56', 'one thousand two hundred thirty-four');
        eq(money.formatBRL(100000000), 'R$ 1.000.000,00', 'one million');
        eq(money.formatBRL(-5), '-R$ 0,05', 'small negative');
        eq(money.formatBRL(-123456), '-R$ 1.234,56', 'negative');
      },
    },
    {
      name: 'half-up rounding',
      weight: 1,
      run: async ({ workspace }) => {
        const { money, invoice } = await load(workspace);
        eq(money.roundHalfUp(0.5), 1, '0.5');
        eq(money.roundHalfUp(2.5), 3, '2.5');
        eq(money.roundHalfUp(50.5), 51, '50.5');
        const items = [{ description: 'X', quantity: 1, unitPriceCents: 101 }];
        deepEq(invoice.calculateInvoice(items, { discountPercent: 50 }), { subtotalCents: 101, discountCents: 51, taxCents: 0, totalCents: 50 }, 'discount 50.5 rounds to 51');
        const taxItems = [{ description: 'Y', quantity: 1, unitPriceCents: 333 }];
        deepEq(invoice.calculateInvoice(taxItems, { taxPercent: 50 }), { subtotalCents: 333, discountCents: 0, taxCents: 167, totalCents: 500 }, 'tax 166.5 rounds to 167');
      },
    },
    {
      name: 'project tests pass (node --test)',
      weight: 1,
      run: async ({ workspace, run }) => {
        const res = await run(process.execPath, ['--test']);
        if (!res.ok) {
          const details = String(res.stderr || res.stdout || res.error || '').slice(-400);
          throw new Error(`node --test failed (exit=${res.exitCode}): ${details}`);
        }
      },
    },
  ],
};
