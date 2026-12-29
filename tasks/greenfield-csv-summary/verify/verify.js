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

function throws(fn, pattern, label) {
  let err = null;
  try { fn(); } catch (e) { err = e; }
  if (!err) throw new Error(`${label}: did not throw an error`);
  if (!(err instanceof Error)) throw new Error(`${label}: thrown error is not instanceof Error`);
  if (pattern && !pattern.test(err.message)) throw new Error(`${label}: message ${JSON.stringify(err.message)} does not contain ${pattern}`);
}

async function load(workspace) {
  const csvFile = path.join(workspace, 'src', 'csv.js');
  const sumFile = path.join(workspace, 'src', 'summarize.js');
  const stamp = `${Date.now()}-${Math.random()}`;
  const csvMod = await import(`${pathToFileURL(csvFile).href}?t=${stamp}`);
  if (typeof csvMod.parseCsv !== 'function') throw new Error('src/csv.js must export the named function parseCsv');
  const sumMod = await import(`${pathToFileURL(sumFile).href}?t=${stamp}`);
  if (typeof sumMod.summarizeSales !== 'function') throw new Error('src/summarize.js must export the named function summarizeSales');
  return { parseCsv: csvMod.parseCsv, summarizeSales: sumMod.summarizeSales };
}

export default {
  checks: [
    {
      name: 'parseCsv basic',
      weight: 1,
      run: async ({ workspace }) => {
        const { parseCsv } = await load(workspace);
        deepEq(parseCsv('region,amount\nnorth,10\nsouth,20'), [['region', 'amount'], ['north', '10'], ['south', '20']], 'simple csv');
      },
    },
    {
      name: 'parseCsv quotes, comma, line break and escaped quotes',
      weight: 2,
      run: async ({ workspace }) => {
        const { parseCsv } = await load(workspace);
        const text = 'name,note\n"Smith, Ana","line1\nline2"\n"Bob ""B""","ok"\n';
        deepEq(parseCsv(text), [['name', 'note'], ['Smith, Ana', 'line1\nline2'], ['Bob "B"', 'ok']], 'csv with quotes');
      },
    },
    {
      name: 'parseCsv BOM, CRLF and trailing blank lines',
      weight: 2,
      run: async ({ workspace }) => {
        const { parseCsv } = await load(workspace);
        deepEq(parseCsv('\uFEFFa,b\r\n1,2\r\n\r\n'), [['a', 'b'], ['1', '2']], 'BOM CRLF');
      },
    },
    {
      name: 'parseCsv unclosed quotes throw error',
      weight: 1,
      run: async ({ workspace }) => {
        const { parseCsv } = await load(workspace);
        throws(() => parseCsv('a,b\n"x,1\n'), /unclosed quote/i, 'unclosed quotes');
      },
    },
    {
      name: 'summarizeSales basic with reversed columns and mixed formats',
      weight: 2,
      run: async ({ workspace }) => {
        const { summarizeSales } = await load(workspace);
        const csv = 'amount,region\n100.00,north\n"1.234,56",South\n 12.5 , NORTH \n';
        deepEq(summarizeSales(csv), { rows: 3, totalCents: 134706, byRegion: { north: 11250, south: 123456 } }, 'basic summary');
      },
    },
    {
      name: 'summarizeSales accepts R$, decimal comma, header with spaces and uppercase',
      weight: 1,
      run: async ({ workspace }) => {
        const { summarizeSales } = await load(workspace);
        const csv = ' Region , AMOUNT \nsouth,"R$ 45,90"\nnorth,"0,99"\ncenter,100\n';
        deepEq(summarizeSales(csv), { rows: 3, totalCents: 14689, byRegion: { south: 4590, north: 99, center: 10000 } }, 'R$ and formats');
      },
    },
    {
      name: 'lines with empty amount are ignored',
      weight: 1,
      run: async ({ workspace }) => {
        const { summarizeSales } = await load(workspace);
        const csv = 'region,amount\nnorth,\nsouth,10\n,,\n';
        deepEq(summarizeSales(csv), { rows: 1, totalCents: 1000, byRegion: { south: 1000 } }, 'empty amount');
      },
    },
    {
      name: 'invalid amount throws error',
      weight: 2,
      run: async ({ workspace }) => {
        const { summarizeSales } = await load(workspace);
        for (const bad of ['abc', '12,34,5', '-5', '1.2.3']) {
          const csv = `region,amount\nnorth,"${bad}"\n`;
          throws(() => summarizeSales(csv), /invalid amount/i, `invalid amount ${bad}`);
        }
      },
    },
    {
      name: 'empty region throws error',
      weight: 1,
      run: async ({ workspace }) => {
        const { summarizeSales } = await load(workspace);
        throws(() => summarizeSales('region,amount\n   ,10\n'), /invalid region/i, 'empty region');
      },
    },
    {
      name: 'missing column throws error',
      weight: 1,
      run: async ({ workspace }) => {
        const { summarizeSales } = await load(workspace);
        throws(() => summarizeSales('name,value\nx,10\n'), /missing column/i, 'missing column');
      },
    },
    {
      name: 'incomplete row throws error',
      weight: 1,
      run: async ({ workspace }) => {
        const { summarizeSales } = await load(workspace);
        throws(() => summarizeSales('region,amount\nnorth\n'), /invalid row/i, 'incomplete row');
      },
    },
    {
      name: 'extra columns are ignored',
      weight: 2,
      run: async ({ workspace }) => {
        const { summarizeSales } = await load(workspace);
        const csv = 'id,amount,region,note\n1,10.00,south,ok\n2,"1.234,56",north,x\n';
        deepEq(summarizeSales(csv), { rows: 2, totalCents: 124456, byRegion: { south: 1000, north: 123456 } }, 'extra columns');
      },
    },
    {
      name: 'empty csv throws error',
      weight: 1,
      run: async ({ workspace }) => {
        const { summarizeSales } = await load(workspace);
        throws(() => summarizeSales(''), null, 'empty csv');
      },
    },
  ],
};
