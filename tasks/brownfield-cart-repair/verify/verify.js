import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function eq(actual, expected, label) {
  if (actual !== expected) throw new Error(`${label}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
}

function throws(fn, ctor, keyword, label) {
  let caught = null;
  try { fn(); } catch (err) { caught = err; }
  if (!caught) throw new Error(`${label}: did not throw`);
  if (!(caught instanceof ctor)) throw new Error(`${label}: expected ${ctor.name}, received ${caught.name}: ${caught.message}`);
  if (keyword && !String(caught.message).includes(keyword)) {
    throw new Error(`${label}: message must contain "${keyword}", got "${caught.message}"`);
  }
}

async function loadCart(workspace) {
  const file = path.join(workspace, 'src', 'cart.js');
  try { await fs.access(file); } catch { throw new Error('src/cart.js is missing'); }
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}-${Math.random()}`);
  if (typeof mod.priceCart !== 'function') throw new Error('src/cart.js must export the named function priceCart');
  return mod.priceCart;
}

function halfEven(x) {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff < 0.5) return floor;
  if (diff > 0.5) return floor + 1;
  return (floor % 2 === 0) ? floor : floor + 1;
}

async function collectJsFiles(dir) {
  const out = [];
  let entries;
  try { entries = await fs.readdir(dir, { withFileTypes: true }); }
  catch (err) { if (err && err.code === 'ENOENT') return out; throw err; }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await collectJsFiles(full)));
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

export default {
  checks: [
    {
      name: 'exports priceCart',
      weight: 1,
      run: async ({ workspace }) => {
        const priceCart = await loadCart(workspace);
        eq(typeof priceCart, 'function', 'typeof priceCart');
      },
    },
    {
      name: 'happy path regression',
      weight: 2,
      run: async ({ workspace }) => {
        const priceCart = await loadCart(workspace);
        const r = priceCart([{ sku: 'a', qty: 2, unitCents: 500 }], {});
        eq(r.subtotalCents, 1000, 'subtotal');
        eq(r.discountCents, 0, 'discount');
        eq(r.taxCents, 0, 'tax');
        eq(r.totalCents, 1000, 'total');
        const d = priceCart([{ sku: 'a', qty: 1, unitCents: 10000 }], { discountPercent: 10, taxPercent: 10 });
        eq(d.discountCents, 1000, 'discount 10%');
        eq(d.taxCents, 900, 'tax on discounted base');
        eq(d.totalCents, 9900, 'total');
      },
    },
    {
      name: 'discount cap and tax on discounted base',
      weight: 3,
      run: async ({ workspace }) => {
        const priceCart = await loadCart(workspace);
        const r = priceCart([{ sku: 'a', qty: 1, unitCents: 10000 }], {
          discountPercent: 50, maxDiscountCents: 2000, taxPercent: 10,
        });
        eq(r.subtotalCents, 10000, 'subtotal');
        eq(r.discountCents, 2000, 'discount capped');
        eq(r.taxCents, 800, 'tax on (subtotal - discount)');
        eq(r.totalCents, 8800, 'total');
      },
    },
    {
      name: 'rounding convention: round-half-to-even',
      weight: 3,
      run: async ({ workspace }) => {
        const priceCart = await loadCart(workspace);
        const taxCases = [[0.05, 0], [0.25, 2], [0.45, 4]];
        for (const [taxPercent, expected] of taxCases) {
          const r = priceCart([{ sku: 'a', qty: 1, unitCents: 1000 }], { taxPercent });
          eq(r.taxCents, expected, `tax half-to-even at taxPercent ${taxPercent}`);
        }
        const d = priceCart([{ sku: 'a', qty: 1, unitCents: 1000 }], { discountPercent: 0.25 });
        eq(d.discountCents, halfEven(2.5), 'discount half-to-even (2.5 -> 2)');
      },
    },
    {
      name: 'free shipping uses discounted order value',
      weight: 2,
      run: async ({ workspace }) => {
        const priceCart = await loadCart(workspace);
        const r = priceCart([{ sku: 'a', qty: 1, unitCents: 10000 }], {
          discountPercent: 20, freeShipThresholdCents: 9000, flatShipCents: 500, taxPercent: 0,
        });
        eq(r.discountCents, 2000, 'discount');
        eq(r.shippingCents, 500, 'shipping charged because discounted value 8000 < 9000');
        eq(r.totalCents, 8500, 'total');
        const free = priceCart([{ sku: 'a', qty: 1, unitCents: 10000 }], {
          discountPercent: 10, freeShipThresholdCents: 9000, flatShipCents: 500, taxPercent: 0,
        });
        eq(free.shippingCents, 0, 'free when discounted value 9000 >= 9000');
      },
    },
    {
      name: 'validation and immutability',
      weight: 2,
      run: async ({ workspace }) => {
        const priceCart = await loadCart(workspace);
        throws(() => priceCart([{ sku: 'a', qty: 0, unitCents: 100 }], {}), RangeError, 'quantity', 'qty 0');
        throws(() => priceCart([{ sku: 'a', qty: 1.5, unitCents: 100 }], {}), RangeError, 'quantity', 'qty 1.5');
        throws(() => priceCart([{ sku: 'a', qty: 1, unitCents: -1 }], {}), RangeError, 'unitCents', 'unitCents -1');
        throws(() => priceCart([{ sku: 'a', qty: 1, unitCents: 1.5 }], {}), RangeError, 'unitCents', 'unitCents 1.5');
        const items = [{ sku: 'b', qty: 1, unitCents: 300 }, { sku: 'a', qty: 2, unitCents: 100 }];
        const snapshot = JSON.stringify(items);
        priceCart(items, {});
        eq(JSON.stringify(items), snapshot, 'items must not be mutated/reordered');
      },
    },
    {
      name: 'REPAIRS.md documents root causes and conventions',
      weight: 1,
      run: async ({ workspace }) => {
        let text;
        try { text = await fs.readFile(path.join(workspace, 'REPAIRS.md'), 'utf8'); }
        catch { throw new Error('REPAIRS.md is missing at workspace root'); }
        const words = text.split(/\s+/).filter(Boolean);
        if (words.length < 60) throw new Error(`REPAIRS.md has ${words.length} words; at least 60 required`);
        for (const kw of ['tax', 'discount', 'shipping', 'round']) {
          if (!new RegExp(kw, 'i').test(text)) throw new Error(`REPAIRS.md must mention "${kw}"`);
        }
      },
    },
    {
      name: 'static: no dependencies and no eval/new Function',
      weight: 1,
      run: async ({ workspace }) => {
        const files = await collectJsFiles(path.join(workspace, 'src'));
        if (files.length === 0) throw new Error('no .js files found under src/');
        for (const file of files) {
          const text = await fs.readFile(file, 'utf8');
          if (/\beval\s*\(/.test(text)) throw new Error(`${path.basename(file)} uses eval`);
          if (/\bnew\s+Function\s*\(/.test(text)) throw new Error(`${path.basename(file)} uses new Function`);
        }
        const pkg = JSON.parse(await fs.readFile(path.join(workspace, 'package.json'), 'utf8'));
        for (const key of ['dependencies', 'devDependencies']) {
          const value = pkg[key];
          if (value && typeof value === 'object' && Object.keys(value).length > 0) {
            throw new Error(`package.json must not declare entries in ${key}`);
          }
        }
      },
    },
  ],
};
