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

async function loadWordFrequency(workspace) {
  const file = path.join(workspace, 'src', 'count.js');
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}-${Math.random()}`);
  if (typeof mod.wordFrequency !== 'function') {
    throw new Error('src/count.js must export the named function wordFrequency');
  }
  return mod.wordFrequency;
}

export default {
  checks: [
    {
      name: 'exports wordFrequency function',
      weight: 1,
      run: async ({ workspace }) => {
        const wordFrequency = await loadWordFrequency(workspace);
        eq(typeof wordFrequency, 'function', 'typeof wordFrequency');
      },
    },
    {
      name: 'README examples',
      weight: 2,
      run: async ({ workspace }) => {
        const wordFrequency = await loadWordFrequency(workspace);
        deepEq(wordFrequency('Good morning, good morning!'), [
          { word: 'good', count: 2 },
          { word: 'morning', count: 2 },
        ], 'good morning');
        deepEq(wordFrequency('Hello, hello... WORLD!'), [
          { word: 'hello', count: 2 },
          { word: 'world', count: 1 },
        ], 'Hello hello WORLD');
      },
    },
    {
      name: 'uppercase and mixed punctuation',
      weight: 2,
      run: async ({ workspace }) => {
        const wordFrequency = await loadWordFrequency(workspace);
        deepEq(wordFrequency('  One, two; THREE! one? two.  '), [
          { word: 'one', count: 2 },
          { word: 'two', count: 2 },
          { word: 'three', count: 1 },
        ], 'uppercase and punctuation');
        deepEq(wordFrequency('a.b,c'), [
          { word: 'a', count: 1 },
          { word: 'b', count: 1 },
          { word: 'c', count: 1 },
        ], 'punctuation as separator');
      },
    },
    {
      name: 'hyphens, underscores and digits',
      weight: 2,
      run: async ({ workspace }) => {
        const wordFrequency = await loadWordFrequency(workspace);
        deepEq(wordFrequency('abc-abc ab12 ab12'), [
          { word: 'ab12', count: 2 },
          { word: 'abc', count: 2 },
        ], 'hyphens and digits');
        deepEq(wordFrequency('a_b a-b a_b'), [
          { word: 'a', count: 3 },
          { word: 'b', count: 3 },
        ], 'underscore and hyphen');
      },
    },
    {
      name: 'alphabetical tie-break',
      weight: 2,
      run: async ({ workspace }) => {
        const wordFrequency = await loadWordFrequency(workspace);
        deepEq(wordFrequency('bbb aaa ccc aaa'), [
          { word: 'aaa', count: 2 },
          { word: 'bbb', count: 1 },
          { word: 'ccc', count: 1 },
        ], 'tie with repetition');
        deepEq(wordFrequency('z y x'), [
          { word: 'x', count: 1 },
          { word: 'y', count: 1 },
          { word: 'z', count: 1 },
        ], 'simple tie');
      },
    },
    {
      name: 'empty or only symbols returns []',
      weight: 1,
      run: async ({ workspace }) => {
        const wordFrequency = await loadWordFrequency(workspace);
        deepEq(wordFrequency(''), [], 'empty string');
        deepEq(wordFrequency('   '), [], 'spaces');
        deepEq(wordFrequency('!!! --- ...'), [], 'symbols');
        deepEq(wordFrequency('___'), [], 'underscores');
      },
    },
    {
      name: 'non-string throws TypeError',
      weight: 2,
      run: async ({ workspace }) => {
        const wordFrequency = await loadWordFrequency(workspace);
        for (const bad of [null, undefined, 123, {}, []]) {
          let threw = null;
          try { wordFrequency(bad); } catch (err) { threw = err; }
          if (!threw) throw new Error(`did not throw for ${JSON.stringify(bad)}`);
          if (!(threw instanceof TypeError)) throw new Error(`expected TypeError for ${JSON.stringify(bad)}, received ${threw.name}`);
        }
      },
    },
  ],
};
