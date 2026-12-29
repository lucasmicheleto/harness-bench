import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

function normIntervals(arr) {
  return arr.slice().map((iv) => [iv.start, iv.end]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function assertIntervals(actual, expected, label) {
  const a = JSON.stringify(normIntervals(actual));
  const e = JSON.stringify(normIntervals(expected));
  if (a !== e) throw new Error(`${label}: expected ${e}, received ${a}`);
}

function assertConcurrency(actual, expected, label) {
  if (typeof actual.count !== 'number' || actual.count !== expected.count) {
    throw new Error(`${label}: expected count=${expected.count}, received ${JSON.stringify(actual.count)}`);
  }
  const a = JSON.stringify(normIntervals(actual.windows || []));
  const e = JSON.stringify(normIntervals(expected.windows || []));
  if (a !== e) throw new Error(`${label}: expected windows=${e}, received ${a}`);
}

async function loadIntervals(workspace) {
  const file = path.join(workspace, 'src', 'intervals.js');
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}-${Math.random()}`);
  for (const fn of ['mergeOverlaps', 'maxConcurrency', 'freeIntervals']) {
    if (typeof mod[fn] !== 'function') throw new Error(`src/intervals.js must export the named function ${fn}`);
  }
  return mod;
}

export default {
  checks: [
    {
      name: 'exports the 3 named functions',
      weight: 1,
      run: async ({ workspace }) => {
        await loadIntervals(workspace);
      },
    },
    {
      name: 'merge: overlapping, adjacent and sorting',
      weight: 2,
      run: async ({ workspace }) => {
        const { mergeOverlaps } = await loadIntervals(workspace);
        assertIntervals(mergeOverlaps([{ start: 0, end: 60 }, { start: 30, end: 90 }]), [{ start: 0, end: 90 }], 'overlapping');
        assertIntervals(mergeOverlaps([{ start: 60, end: 120 }, { start: 0, end: 60 }]), [{ start: 0, end: 120 }], 'adjacent');
        assertIntervals(mergeOverlaps([{ start: 120, end: 180 }, { start: 0, end: 10 }]), [{ start: 0, end: 10 }, { start: 120, end: 180 }], 'separate');
        assertIntervals(mergeOverlaps([]), [], 'empty');
      },
    },
    {
      name: 'midnight wrap and full day',
      weight: 2,
      run: async ({ workspace }) => {
        const { mergeOverlaps } = await loadIntervals(workspace);
        assertIntervals(mergeOverlaps([{ start: 1380, end: 60 }]), [{ start: 0, end: 60 }, { start: 1380, end: 1440 }], 'pure wrap');
        assertIntervals(mergeOverlaps([{ start: 0, end: 0 }]), [{ start: 0, end: 1440 }], 'full day');
        assertIntervals(mergeOverlaps([{ start: 1380, end: 60 }, { start: 30, end: 70 }]), [{ start: 0, end: 70 }, { start: 1380, end: 1440 }], 'wrap + overlapping');
      },
    },
    {
      name: 'max concurrency (sweep-line)',
      weight: 3,
      run: async ({ workspace }) => {
        const { maxConcurrency } = await loadIntervals(workspace);
        assertConcurrency(maxConcurrency([{ start: 0, end: 120 }, { start: 60, end: 180 }, { start: 60, end: 100 }]), { count: 3, windows: [{ start: 60, end: 100 }] }, 'peak 3');
        assertConcurrency(maxConcurrency([{ start: 0, end: 30 }, { start: 10, end: 40 }, { start: 20, end: 50 }, { start: 30, end: 60 }]), { count: 3, windows: [{ start: 20, end: 40 }] }, 'peak at boundary');
        assertConcurrency(maxConcurrency([]), { count: 0, windows: [] }, 'empty');
        assertConcurrency(maxConcurrency([{ start: 0, end: 10 }, { start: 50, end: 60 }, { start: 100, end: 110 }]), { count: 1, windows: [{ start: 0, end: 10 }, { start: 50, end: 60 }, { start: 100, end: 110 }] }, 'isolated');
      },
    },
    {
      name: 'free gaps',
      weight: 2,
      run: async ({ workspace }) => {
        const { freeIntervals } = await loadIntervals(workspace);
        assertIntervals(freeIntervals([{ start: 60, end: 120 }, { start: 240, end: 300 }], { from: 0, to: 360 }), [{ start: 0, end: 60 }, { start: 120, end: 240 }, { start: 300, end: 360 }], 'gaps');
        assertIntervals(freeIntervals([{ start: 0, end: 0 }], { from: 0, to: 1440 }), [], 'full day with no gaps');
        assertIntervals(freeIntervals([{ start: 0, end: 60 }, { start: 60, end: 120 }], { from: 0, to: 1440 }), [{ start: 120, end: 1440 }], 'adjacent');
        assertIntervals(freeIntervals([{ start: 1380, end: 60 }], { from: 0, to: 1440 }), [{ start: 60, end: 1380 }], 'wrap leaves half');
      },
    },
    {
      name: 'type and range validation',
      weight: 1,
      run: async ({ workspace }) => {
        const { mergeOverlaps, freeIntervals } = await loadIntervals(workspace);
        let threw;
        try { mergeOverlaps([{ start: 0.5, end: 60 }]); } catch (e) { threw = e; }
        if (!threw || !(threw instanceof TypeError)) throw new Error(`non-integer should throw TypeError, received ${threw && threw.name}`);
        for (const bad of [{ start: -1, end: 60 }, { start: 0, end: 1440 }, { start: 1440, end: 0 }]) {
          let t = null;
          try { mergeOverlaps([bad]); } catch (e) { t = e; }
          if (!t || !(t instanceof RangeError)) throw new Error(`out of range ${JSON.stringify(bad)} should throw RangeError, received ${t && t.name}`);
        }
        let fromEq = null;
        try { freeIntervals([{ start: 0, end: 10 }], { from: 60, to: 60 }); } catch (e) { fromEq = e; }
        if (!fromEq || !(fromEq instanceof RangeError)) throw new Error(`from>=to should throw RangeError, received ${fromEq && fromEq.name}`);
      },
    },
    {
      name: 'ASSUMPTIONS.md documents the decisions',
      weight: 1,
      run: async ({ workspace }) => {
        const file = path.join(workspace, 'ASSUMPTIONS.md');
        if (!fs.existsSync(file)) throw new Error('ASSUMPTIONS.md missing at workspace root');
        const content = fs.readFileSync(file, 'utf8').toLowerCase();
        const hit = ['exclusiv', 'inclusiv', 'open', 'closed', 'midnight', 'half-open'].some((k) => content.includes(k));
        if (!hit) throw new Error('ASSUMPTIONS.md does not mention the endpoint/midnight convention');
      },
    },
  ],
};
