import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function eq(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

async function loadEvaluate(workspace) {
  const file = path.join(workspace, 'src', 'expr.js');
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}-${Math.random()}`);
  if (typeof mod.evaluate !== 'function') {
    throw new Error('src/expr.js must export the named function evaluate');
  }
  return mod.evaluate;
}

function expectThrows(fn, ErrorClass, label) {
  let threw = null;
  try {
    fn();
  } catch (err) {
    threw = err;
  }
  if (!threw) throw new Error(`did not throw for ${label}`);
  if (!(threw instanceof ErrorClass)) {
    throw new Error(`expected ${ErrorClass.name} for ${label}, received ${threw.name}: ${threw.message}`);
  }
}

// Reference oracle: recursive-descent evaluator with the same semantics.
function refTokenize(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch >= '0' && ch <= '9') {
      let j = i;
      while (j < expr.length && expr[j] >= '0' && expr[j] <= '9') j++;
      tokens.push({ type: 'num', value: Number(expr.slice(i, j)) });
      i = j;
      continue;
    }
    if ('+-*/()'.includes(ch)) {
      tokens.push({ type: ch === '(' || ch === ')' ? ch : 'op', value: ch });
      i++;
      continue;
    }
    throw new Error(`ref: invalid character ${JSON.stringify(ch)}`);
  }
  return tokens;
}

function refEval(expr) {
  const tokens = refTokenize(expr);
  let pos = 0;
  const peek = () => tokens[pos];
  function parseExpr() {
    let value = parseTerm();
    while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = tokens[pos++].value;
      const rhs = parseTerm();
      value = op === '+' ? value + rhs : value - rhs;
    }
    return value;
  }
  function parseTerm() {
    let value = parseUnary();
    while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = tokens[pos++].value;
      const rhs = parseUnary();
      if (op === '*') value *= rhs;
      else {
        if (rhs === 0) throw new Error('ref: division by zero');
        value = Math.trunc(value / rhs);
      }
    }
    return value;
  }
  function parseUnary() {
    if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = tokens[pos++].value;
      const value = parseUnary();
      return op === '-' ? -value : value;
    }
    return parsePrimary();
  }
  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error('ref: unexpected end of input');
    if (tok.type === 'num') { pos++; return tok.value; }
    if (tok.type === '(') {
      pos++;
      const value = parseExpr();
      if (!peek() || peek().type !== ')') throw new Error('ref: missing )');
      pos++;
      return value;
    }
    throw new Error(`ref: unexpected token ${JSON.stringify(tok.value)}`);
  }
  const value = parseExpr();
  if (pos !== tokens.length) throw new Error('ref: trailing tokens');
  return value;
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

function genTree(depth, rng) {
  if (depth === 0 || rng() < 0.35) {
    return { kind: 'num', value: Math.floor(rng() * 10) };
  }
  const left = genTree(depth - 1, rng);
  const right = genTree(depth - 1, rng);
  const ops = ['+', '-', '*', '/'];
  let op = ops[Math.floor(rng() * ops.length)];
  let value;
  if (op === '/') {
    if (right.value === 0) op = '+';
  }
  if (op === '+') value = left.value + right.value;
  else if (op === '-') value = left.value - right.value;
  else if (op === '*') value = left.value * right.value;
  else value = Math.trunc(left.value / right.value);
  let node = { kind: 'bin', op, left, right, value };
  if (rng() < 0.3) {
    const uop = rng() < 0.5 ? '+' : '-';
    node = { kind: 'un', op: uop, arg: node, value: uop === '-' ? -value : value };
  }
  return node;
}

function serializeTree(node, rng) {
  if (node.kind === 'num') return String(node.value);
  if (node.kind === 'un') {
    const sp = rng() < 0.3 ? ' ' : '';
    let inner = serializeTree(node.arg, rng);
    if (rng() < 0.25) inner = `(${inner})`;
    return `${node.op}${sp}${inner}`;
  }
  const sp1 = rng() < 0.35 ? ' ' : '';
  const sp2 = rng() < 0.35 ? ' ' : '';
  const left = serializeTree(node.left, rng);
  const right = serializeTree(node.right, rng);
  // Always parenthesize binary nodes so the serialized text preserves the
  // generated tree structure (and therefore the division-by-zero guards).
  let out = `(${left}${sp1}${node.op}${sp2}${right})`;
  if (rng() < 0.25) out = `(${out})`;
  return out;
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
      name: 'exports evaluate function',
      weight: 1,
      run: async ({ workspace }) => {
        const evaluate = await loadEvaluate(workspace);
        eq(typeof evaluate, 'function', 'typeof evaluate');
      },
    },
    {
      name: 'README examples',
      weight: 2,
      run: async ({ workspace }) => {
        const evaluate = await loadEvaluate(workspace);
        const cases = [
          ['1 + 2 * 3', 7],
          ['(1 + 2) * 3', 9],
          ['-4 + 10 / 2', 1],
          ['-(3 - 5) * 2', 4],
          ['7 / 2', 3],
          ['-7 / 2', -3],
          [' 10 - -3 ', 13],
        ];
        for (const [expr, expected] of cases) {
          eq(evaluate(expr), expected, JSON.stringify(expr));
        }
      },
    },
    {
      name: 'precedence, associativity, unary, parens and whitespace',
      weight: 2,
      run: async ({ workspace }) => {
        const evaluate = await loadEvaluate(workspace);
        const cases = [
          ['2*3+4*5', 26],
          ['20/2/5', 2],
          ['2-3-4', -5],
          ['--5', 5],
          ['+3*-2', -6],
          ['1 + (2 * (3 + 4))', 15],
          ['  ( 8 - 3 ) * 2 ', 10],
        ];
        for (const [expr, expected] of cases) {
          eq(evaluate(expr), expected, JSON.stringify(expr));
        }
      },
    },
    {
      name: 'error contract',
      weight: 2,
      run: async ({ workspace }) => {
        const evaluate = await loadEvaluate(workspace);
        for (const bad of [null, 123, {}, []]) {
          expectThrows(() => evaluate(bad), TypeError, `non-string ${JSON.stringify(bad)}`);
        }
        const malformed = ['', '   ', '1 +', '(1+2', '1 2', 'abc', '3/0', '1 + * 2'];
        for (const expr of malformed) {
          expectThrows(() => evaluate(expr), Error, JSON.stringify(expr));
        }
      },
    },
    {
      name: 'static check: no eval or new Function under src',
      weight: 1,
      run: async ({ workspace }) => {
        const srcDir = path.join(workspace, 'src');
        const files = await collectJsFiles(srcDir);
        if (files.length === 0) throw new Error('no .js files found under src/');
        const patterns = [/\beval\s*\(/, /\bnew\s+Function\b/];
        for (const file of files) {
          const text = await fs.readFile(file, 'utf8');
          for (const pattern of patterns) {
            if (pattern.test(text)) {
              throw new Error(`${path.relative(workspace, file)} matches forbidden pattern ${pattern}`);
            }
          }
        }
      },
    },
    {
      name: 'deterministic property-based and algebraic invariants',
      weight: 3,
      run: async ({ workspace }) => {
        const evaluate = await loadEvaluate(workspace);
        const rng = mulberry32(0xC0FFEE);
        for (let i = 0; i < 300; i++) {
          const tree = genTree(3, rng);
          const expr = serializeTree(tree, rng);
          const expected = refEval(expr);
          const actual = evaluate(expr);
          if (actual !== expected) {
            throw new Error(`oracle mismatch for ${JSON.stringify(expr)}: expected ${expected}, actual ${actual}`);
          }
          const checks = [
            [`(${expr})`, evaluate(expr)],
            [`-(-(${expr}))`, evaluate(expr)],
            [`${expr} + 0`, evaluate(expr)],
          ];
          for (const [wrapped, want] of checks) {
            const got = evaluate(wrapped);
            if (got !== want) {
              throw new Error(`invariant mismatch for ${JSON.stringify(wrapped)}: expected ${want}, actual ${got}`);
            }
          }
        }
      },
    },
    {
      name: 'INVARIANTS.md exists, >= 80 words, mentions invariant',
      weight: 1,
      run: async ({ workspace }) => {
        const file = path.join(workspace, 'INVARIANTS.md');
        let text;
        try {
          text = await fs.readFile(file, 'utf8');
        } catch {
          throw new Error('INVARIANTS.md is missing at workspace root');
        }
        const words = text.split(/\s+/).filter(Boolean);
        if (words.length < 80) {
          throw new Error(`INVARIANTS.md has ${words.length} words; at least 80 required`);
        }
        if (!/invariant/i.test(text)) {
          throw new Error('INVARIANTS.md must contain the word "invariant"');
        }
      },
    },
  ],
};
