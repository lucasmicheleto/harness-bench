import path from 'node:path';
import { pathToFileURL } from 'node:url';

function eq(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

async function loadSlugify(workspace) {
  const file = path.join(workspace, 'src', 'slugify.js');
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}-${Math.random()}`);
  if (typeof mod.slugify !== 'function') {
    throw new Error('src/slugify.js must export the named function slugify');
  }
  return mod.slugify;
}

export default {
  checks: [
    {
      name: 'exports slugify function',
      weight: 1,
      run: async ({ workspace }) => {
        const slugify = await loadSlugify(workspace);
        eq(typeof slugify, 'function', 'typeof slugify');
      },
    },
    {
      name: 'README examples',
      weight: 2,
      run: async ({ workspace }) => {
        const slugify = await loadSlugify(workspace);
        eq(slugify('Café, World!'), 'cafe-world', 'Café, World!');
        eq(slugify('  Résumé & Naïve  '), 'resume-naive', 'Résumé & Naïve');
        eq(slugify('Café__With--Milk'), 'cafe-with-milk', 'Café__With--Milk');
      },
    },
    {
      name: 'accents and uppercase',
      weight: 1,
      run: async ({ workspace }) => {
        const slugify = await loadSlugify(workspace);
        eq(slugify('Naïve Café'), 'naive-cafe', 'Naïve Café');
        eq(slugify('Crème Brûlée'), 'creme-brulee', 'Crème Brûlée');
        eq(slugify('CAFÉ'), 'cafe', 'CAFÉ');
      },
    },
    {
      name: 'empty or only symbols',
      weight: 1,
      run: async ({ workspace }) => {
        const slugify = await loadSlugify(workspace);
        eq(slugify(''), '', 'empty string');
        eq(slugify('   '), '', 'spaces');
        eq(slugify('!!! @#$'), '', 'symbols');
        eq(slugify('---'), '', 'hyphens');
      },
    },
    {
      name: 'non-string throws TypeError',
      weight: 2,
      run: async ({ workspace }) => {
        const slugify = await loadSlugify(workspace);
        for (const bad of [null, undefined, 123, {}, []]) {
          let threw = null;
          try { slugify(bad); } catch (err) { threw = err; }
          if (!threw) throw new Error(`did not throw for ${JSON.stringify(bad)}`);
          if (!(threw instanceof TypeError)) throw new Error(`expected TypeError for ${JSON.stringify(bad)}, received ${threw.name}`);
        }
      },
    },
    {
      name: 'custom separator',
      weight: 2,
      run: async ({ workspace }) => {
        const slugify = await loadSlugify(workspace);
        eq(slugify('Hello World!', { separator: '_' }), 'hello_world', 'separator _');
        eq(slugify('Résumé & Naïve', { separator: '.' }), 'resume.naive', 'separator .');
        eq(slugify('a.b c', { separator: '.' }), 'a.b.c', 'separator . with dot in input');
        eq(slugify('a b', { separator: '+' }), 'a+b', 'separator +');
      },
    },
    {
      name: 'maxLength truncates and removes trailing separator',
      weight: 2,
      run: async ({ workspace }) => {
        const slugify = await loadSlugify(workspace);
        eq(slugify('abcdefghijkl', { maxLength: 10 }), 'abcdefghij', 'maxLength 10');
        eq(slugify('hello world', { maxLength: 6 }), 'hello', 'maxLength 6');
        eq(slugify('hello world', { maxLength: 5 }), 'hello', 'maxLength 5');
        eq(slugify('abc def', { maxLength: 3 }), 'abc', 'maxLength 3');
      },
    },
    {
      name: 'idempotency and mixed punctuation',
      weight: 1,
      run: async ({ workspace }) => {
        const slugify = await loadSlugify(workspace);
        eq(slugify('  Café---World!!! 2026 '), 'cafe-world-2026', 'mixed punctuation');
        eq(slugify(slugify('Café, World!')), 'cafe-world', 'idempotency');
      },
    },
  ],
};
