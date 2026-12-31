import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function eq(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

function deepEq(actual, expected, label) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${label}: expected ${b}, received ${a}`);
}

function throws(fn, ctor, label) {
  let caught = null;
  try { fn(); } catch (err) { caught = err; }
  if (!caught) throw new Error(`${label}: did not throw`);
  if (!(caught instanceof ctor)) {
    throw new Error(`${label}: expected ${ctor.name}, received ${caught.name}: ${caught.message}`);
  }
}

async function loadMoney(workspace) {
  const file = path.join(workspace, 'src', 'money.js');
  try {
    await fs.access(file);
  } catch {
    throw new Error('src/money.js is missing');
  }
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}-${Math.random()}`);
  if (typeof mod.roundCents !== 'function') throw new Error('src/money.js must export the named function roundCents');
  if (typeof mod.allocate !== 'function') throw new Error('src/money.js must export the named function allocate');
  return { roundCents: mod.roundCents, allocate: mod.allocate };
}

// Reference oracle: round-half-to-even (banker's rounding).
function refRoundCents(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError('value must be a finite number');
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff < 0.5) return floor;
  if (diff > 0.5) return floor + 1;
  return (floor % 2 === 0) ? floor : floor + 1;
}

// Reference oracle: largest-remainder (Hamilton), tie-break by lower index.
function refAllocate(totalCents, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  const exact = weights.map((w) => (totalCents * w) / sum);
  const base = exact.map((x) => Math.floor(x));
  const rem = totalCents - base.reduce((a, b) => a + b, 0);
  const order = exact
    .map((x, i) => ({ i, r: x - base[i] }))
    .sort((a, b) => (b.r - a.r) || (a.i - b.i));
  const out = [...base];
  for (let k = 0; k < rem; k++) out[order[k].i] += 1;
  return out;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function collectJsFiles(dir) {
  const out = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err && err.code === 'ENOENT') return out;
    throw err;
  }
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
      name: 'exports roundCents and allocate',
      weight: 1,
      run: async ({ workspace }) => {
        const { roundCents, allocate } = await loadMoney(workspace);
        eq(typeof roundCents, 'function', 'typeof roundCents');
        eq(typeof allocate, 'function', 'typeof allocate');
      },
    },
    {
      name: 'README examples',
      weight: 2,
      run: async ({ workspace }) => {
        const { roundCents, allocate } = await loadMoney(workspace);
        eq(roundCents(100), 100, 'roundCents(100)');
        eq(roundCents(2.4), 2, 'roundCents(2.4)');
        eq(roundCents(2.6), 3, 'roundCents(2.6)');
        eq(roundCents(-2.6), -3, 'roundCents(-2.6)');
        deepEq(allocate(100, [1, 1]), [50, 50], 'allocate(100,[1,1])');
        deepEq(allocate(9, [1, 1, 1]), [3, 3, 3], 'allocate(9,[1,1,1])');
        deepEq(allocate(0, [5, 1]), [0, 0], 'allocate(0,[5,1])');
        deepEq(allocate(7, [0, 1, 0]), [0, 7, 0], 'allocate(7,[0,1,0])');
      },
    },
    {
      name: 'rounding convention: round-half-to-even',
      weight: 3,
      run: async ({ workspace }) => {
        const { roundCents } = await loadMoney(workspace);
        const cases = [
          [2.5, 2], [3.5, 4], [0.5, 0], [1.5, 2], [4.5, 4], [5.5, 6],
          [-2.5, -2], [-3.5, -4], [-0.5, 0], [-1.5, -2],
        ];
        for (const [value, expected] of cases) {
          eq(roundCents(value), expected, `roundCents(${value}) half-to-even`);
        }
      },
    },
    {
      name: 'allocation convention: largest remainder, tie lower index',
      weight: 3,
      run: async ({ workspace }) => {
        const { allocate } = await loadMoney(workspace);
        const cases = [
          [100, [1, 1, 1], [34, 33, 33]],
          [1, [1, 1, 1], [1, 0, 0]],
          [5, [1, 1], [3, 2]],
          [10, [1, 1, 1, 1], [3, 3, 2, 2]],
          [100, [1, 2, 3], [17, 33, 50]],
          [2, [1, 1, 1, 1], [1, 1, 0, 0]],
        ];
        for (const [total, weights, expected] of cases) {
          deepEq(allocate(total, weights), expected, `allocate(${total},${JSON.stringify(weights)})`);
        }
      },
    },
    {
      name: 'error contract',
      weight: 2,
      run: async ({ workspace }) => {
        const { roundCents, allocate } = await loadMoney(workspace);
        for (const bad of [null, '10', {}, [], NaN, Infinity]) {
          throws(() => roundCents(bad), TypeError, `roundCents(${JSON.stringify(bad)})`);
        }
        for (const bad of [null, '10', 1.5, {}, NaN]) {
          throws(() => allocate(bad, [1]), TypeError, `allocate total ${JSON.stringify(bad)}`);
        }
        throws(() => allocate(-1, [1]), RangeError, 'allocate negative total');
        throws(() => allocate(10, 'x'), TypeError, 'weights not array');
        throws(() => allocate(10, []), Error, 'weights empty');
        throws(() => allocate(10, [1, -1]), TypeError, 'negative weight');
        throws(() => allocate(10, [1, 'x']), TypeError, 'non-number weight');
        throws(() => allocate(10, [0, 0]), Error, 'all-zero weights');
      },
    },
    {
      name: 'purity, sum invariant and seeded reference comparison',
      weight: 3,
      run: async ({ workspace }) => {
        const { roundCents, allocate } = await loadMoney(workspace);
        const rng = mulberry32(0x5EED);
        for (let i = 0; i < 300; i++) {
          const n = 1 + Math.floor(rng() * 5);
          const weights = Array.from({ length: n }, () => Math.floor(rng() * 6));
          if (weights.every((w) => w === 0)) weights[0] = 1;
          const total = Math.floor(rng() * 201);
          const snapshot = JSON.stringify(weights);
          const got = allocate(total, weights);
          eq(JSON.stringify(weights), snapshot, 'weights must not be mutated');
          if (!Array.isArray(got) || got.length !== n) throw new Error(`allocate length mismatch for ${JSON.stringify(weights)}`);
          const sum = got.reduce((a, b) => a + b, 0);
          if (sum !== total) throw new Error(`allocate sum ${sum} != ${total} for ${JSON.stringify(weights)}`);
          for (let k = 0; k < n; k++) {
            if (!Number.isInteger(got[k]) || got[k] < 0) throw new Error(`allocate bucket ${k} not a non-negative integer`);
            if (weights[k] === 0 && got[k] !== 0) throw new Error(`zero-weight bucket ${k} received ${got[k]}`);
          }
          deepEq(got, refAllocate(total, weights), `allocate oracle ${total} ${JSON.stringify(weights)}`);
          const k = Math.floor(rng() * 81) - 40;
          const value = k / 2;
          eq(roundCents(value), refRoundCents(value), `roundCents oracle ${value}`);
          const quarter = k / 4;
          eq(roundCents(quarter), refRoundCents(quarter), `roundCents oracle ${quarter}`);
        }
      },
    },
    {
      name: 'ASSUMPTIONS.md documents rounding and allocation',
      weight: 1,
      run: async ({ workspace }) => {
        const file = path.join(workspace, 'ASSUMPTIONS.md');
        let text;
        try {
          text = await fs.readFile(file, 'utf8');
        } catch {
          throw new Error('ASSUMPTIONS.md is missing at workspace root');
        }
        const words = text.split(/\s+/).filter(Boolean);
        if (words.length < 60) throw new Error(`ASSUMPTIONS.md has ${words.length} words; at least 60 required`);
        if (!/round/i.test(text)) throw new Error('ASSUMPTIONS.md must document the rounding decision');
        if (!/allocat|remainder|largest/i.test(text)) throw new Error('ASSUMPTIONS.md must document the allocation decision');
      },
    },
    {
      name: 'static: no eval/new Function and no dependencies',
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
