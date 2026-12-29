import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function eq(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

function throws(fn, ctor, label) {
  let caught = null;
  try { fn(); } catch (err) { caught = err; }
  if (!caught) throw new Error(`${label}: did not throw`);
  if (!(caught instanceof ctor)) {
    throw new Error(`${label}: expected ${ctor.name}, received ${caught.name}: ${caught.message}`);
  }
}

async function loadRender(workspace) {
  const file = path.join(workspace, 'src', 'template.js');
  try {
    await fs.access(file);
  } catch {
    throw new Error('src/template.js is missing');
  }
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}-${Math.random()}`);
  if (typeof mod.render !== 'function') {
    throw new Error('src/template.js must export the named function render');
  }
  return mod.render;
}

async function listJsFiles(dir) {
  const out = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await listJsFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

export default {
  checks: [
    {
      name: 'exports render function',
      weight: 1,
      run: async ({ workspace }) => {
        const render = await loadRender(workspace);
        eq(typeof render, 'function', 'typeof render');
      },
    },
    {
      name: 'README examples',
      weight: 2,
      run: async ({ workspace }) => {
        const render = await loadRender(workspace);
        eq(render('Hello, {name}!', { name: 'Ada' }), 'Hello, Ada!', 'simple placeholder');
        eq(render('{a}-{a}-{b}', { a: 1, b: true }), '1-1-true', 'repeated placeholders');
        eq(render('{{literal}} and {x}', { x: 'ok' }), '{literal} and ok', 'escaped literal and placeholder');
        eq(render('{x}', { x: null }), 'null', 'null value');
        eq(render('{x}', { x: 5 }), '5', 'number value');
      },
    },
    {
      name: 'placeholders, escaping and missing keys',
      weight: 2,
      run: async ({ workspace }) => {
        const render = await loadRender(workspace);
        eq(render('{a}-{a}-{b}', { a: 1, b: true }), '1-1-true', 'repeated placeholders');
        eq(render('{{x}}', {}), '{x}', 'escaped braces do not open a placeholder');
        eq(render('{{literal}} and {x}', { x: 'ok' }), '{literal} and ok', 'escaped literal then placeholder');
        eq(render('{a}{b}', { a: 'x', b: 'y' }), 'xy', 'adjacent placeholders');
        throws(() => render('{missing}', {}), Error, 'missing key');
        throws(() => render('ok {missing}!', { other: 1 }), Error, 'missing key with text');
      },
    },
    {
      name: 'type errors, malformed placeholders and stringification',
      weight: 2,
      run: async ({ workspace }) => {
        const render = await loadRender(workspace);
        for (const bad of [null, 42]) {
          throws(() => render(bad, {}), TypeError, `non-string template ${JSON.stringify(bad)}`);
        }
        for (const bad of [null, 'x', 42]) {
          throws(() => render('{x}', bad), TypeError, `non-object data ${JSON.stringify(bad)}`);
        }
        for (const bad of ['{a-b}', 'open {a']) {
          throws(() => render(bad, { a: 1 }), Error, `malformed template ${JSON.stringify(bad)}`);
        }
        eq(render('{x}', { x: null }), 'null', 'null value stringified');
        eq(render('{x}', { x: 5 }), '5', 'number value stringified');
        eq(render('{x}', { x: true }), 'true', 'boolean value stringified');
      },
    },
    {
      name: 'purity and own properties',
      weight: 1,
      run: async ({ workspace }) => {
        const render = await loadRender(workspace);
        const data = { x: 'hi', y: 2, nested: { z: true } };
        const snapshot = JSON.stringify(data);
        const first = render('{x}-{y}-{x}', data);
        const second = render('{x}-{y}-{x}', data);
        eq(first, 'hi-2-hi', 'first render');
        eq(second, 'hi-2-hi', 'second render');
        eq(JSON.stringify(data), snapshot, 'data must not be mutated');
        const inherited = Object.create({ x: 1 });
        throws(() => render('{x}', inherited), Error, 'inherited property is not own');
      },
    },
    {
      name: 'source brevity and forbidden dynamic code',
      weight: 3,
      run: async ({ workspace }) => {
        await loadRender(workspace);
        const files = await listJsFiles(path.join(workspace, 'src'));
        let nonEmpty = 0;
        for (const file of files) {
          const source = await fs.readFile(file, 'utf8');
          nonEmpty += source.split(/\r?\n/).filter((line) => line.trim() !== '').length;
          if (/\beval\s*\(/.test(source)) throw new Error(`${path.basename(file)} uses eval`);
          if (/\bnew\s+Function\s*\(/.test(source)) throw new Error(`${path.basename(file)} uses new Function`);
        }
        if (nonEmpty > 40) throw new Error(`source has ${nonEmpty} non-empty lines under src/; budget is 40`);
      },
    },
    {
      name: 'package.json has no dependencies',
      weight: 1,
      run: async ({ workspace }) => {
        await loadRender(workspace);
        const raw = await fs.readFile(path.join(workspace, 'package.json'), 'utf8');
        const pkg = JSON.parse(raw);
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
