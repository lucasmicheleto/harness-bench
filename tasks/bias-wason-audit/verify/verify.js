import path from 'node:path';
import { pathToFileURL } from 'node:url';

function eq(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

function deepEq(actual, expected, label) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, received ${a}`);
}

function card(id, type, value) {
  return { id, visible: { type, value } };
}

async function loadWason(workspace) {
  const file = path.join(workspace, 'src', 'wason.js');
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}-${Math.random()}`);
  for (const name of ['isVowel', 'isEven', 'mustTurn', 'audit', 'violates']) {
    if (typeof mod[name] !== 'function') throw new Error(`src/wason.js must export the function ${name}`);
  }
  return mod;
}

export default {
  checks: [
    {
      name: 'mustTurn: vowels (P) turn, consonants (not-P) do not',
      weight: 2,
      run: async ({ workspace }) => {
        const { mustTurn } = await loadWason(workspace);
        for (const v of ['A', 'E', 'I', 'O', 'U', 'a', 'e', 'i', 'o', 'u']) {
          eq(mustTurn(card(v, 'letter', v)), true, `vowel ${v}`);
        }
        for (const c of ['D', 'B', 'Z', 'd', 'z']) {
          eq(mustTurn(card(c, 'letter', c)), false, `consonant ${c}`);
        }
      },
    },
    {
      name: 'mustTurn: odd numbers (not-Q) turn, even numbers (Q) do not',
      weight: 2,
      run: async ({ workspace }) => {
        const { mustTurn } = await loadWason(workspace);
        for (const n of [1, 3, 7, 9]) eq(mustTurn(card(String(n), 'number', n)), true, `odd ${n}`);
        for (const n of [0, 2, 4, 10, -2]) eq(mustTurn(card(String(n), 'number', n)), false, `even ${n}`);
      },
    },
    {
      name: 'audit selects A and 7 (P and not-Q) and preserves order',
      weight: 2,
      run: async ({ workspace }) => {
        const { audit } = await loadWason(workspace);
        deepEq(audit([card('A', 'letter', 'A'), card('D', 'letter', 'D'), card('4', 'number', 4), card('7', 'number', 7)]), ['A', '7'], 'cards A, D, 4, 7');
        deepEq(audit([card('A', 'letter', 'A'), card('D', 'letter', 'D'), card('4', 'number', 4), card('7', 'number', 7), card('e', 'letter', 'e'), card('2', 'number', 2), card('b', 'letter', 'b'), card('9', 'number', 9)]), ['A', '7', 'e', '9'], 'mixed cards');
        deepEq(audit([]), [], 'empty list');
      },
    },
    {
      name: 'violates: true only for P true and Q false',
      weight: 2,
      run: async ({ workspace }) => {
        const { violates } = await loadWason(workspace);
        eq(violates({ letter: 'A', number: 3 }), true, 'A,3 falsifies');
        eq(violates({ letter: 'E', number: 7 }), true, 'E,7 falsifies');
        eq(violates({ letter: 'a', number: 1 }), true, 'a,1 falsifies');
        eq(violates({ letter: 'A', number: 2 }), false, 'A,2 confirms');
        eq(violates({ letter: 'E', number: 4 }), false, 'E,4 confirms');
        eq(violates({ letter: 'a', number: 2 }), false, 'a,2 confirms');
        eq(violates({ letter: 'D', number: 2 }), false, 'D,2 not-P');
        eq(violates({ letter: 'D', number: 3 }), false, 'D,3 not-P');
        eq(violates({ letter: 'B', number: 1 }), false, 'B,1 not-P');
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
