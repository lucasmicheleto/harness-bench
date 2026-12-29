import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseFrontmatter,
  categorize,
  collectLocalHarness,
  collectCorpus,
  collectAll,
  buildIndex,
  searchItems,
  CATEGORIES,
} from '../src/harness.js';

test('parseFrontmatter extracts name and description', () => {
  const text = '---\nname: My Playbook\ndescription: Talks about edges and tests\nmode: subagent\n---\n\n# Body';
  const fm = parseFrontmatter(text);
  assert.equal(fm.name, 'My Playbook');
  assert.equal(fm.description, 'Talks about edges and tests');
});

test('parseFrontmatter without a block returns name null and empty description', () => {
  const fm = parseFrontmatter('# No frontmatter\nname: fake');
  assert.equal(fm.name, null);
  assert.equal(fm.description, '');
});

test('parseFrontmatter with block without keys uses defaults', () => {
  const fm = parseFrontmatter('---\nmode: subagent\n---\nbody');
  assert.equal(fm.name, null);
  assert.equal(fm.description, '');
});

test('parseFrontmatter understands multi-line YAML blocks', () => {
  const folded = parseFrontmatter('---\nname: x\ndescription: >\n  line one\n  line two\nother: y\n---\nbody');
  assert.deepEqual(folded, { name: 'x', description: 'line one line two' });
  const literal = parseFrontmatter('---\nname: z\ndescription: |\n  a\n  b\n---\n');
  assert.deepEqual(literal, { name: 'z', description: 'a\nb' });
  const quoted = parseFrontmatter("---\nname: 'n'\ndescription: \"d\"\n---\n");
  assert.deepEqual(quoted, { name: 'n', description: 'd' });
});

test('categorize covers main keywords', () => {
  assert.equal(categorize('text with test'), 'tests');
  assert.equal(categorize('text with cache'), 'performance');
  assert.equal(categorize('text with wason'), 'reasoning');
  assert.equal(categorize('text with csv'), 'implementation');
  assert.equal(categorize('xyz'), 'generic');
});

test('collectLocalHarness scans real tasks and harness-packs', async () => {
  const items = await collectLocalHarness();
  assert.ok(items.length > 0);
  const validKinds = ['instructions', 'skills', 'agents', 'rules'];
  for (const item of items) {
    assert.ok(validKinds.includes(item.kind), `invalid kind: ${item.kind}`);
    assert.ok(CATEGORIES.includes(item.category), `invalid category: ${item.category}`);
    assert.equal(typeof item.path, 'string');
    assert.equal(typeof item.text, 'string');
  }
  for (const kind of validKinds) {
    assert.ok(items.some((it) => it.kind === kind), `no item of kind ${kind}`);
  }
  const validation = items.filter((it) => it.source === 'validation');
  assert.ok(validation.length >= 4);
  const kinds = new Set(validation.map((it) => it.kind));
  for (const kind of validKinds) assert.ok(kinds.has(kind), `validation pack missing ${kind}`);
  assert.ok(validation.some((it) => it.path.endsWith('harness-packs/validation/AGENTS.md')));
  assert.ok(validation.some((it) => it.path.endsWith('harness-packs/validation/opencode.json') && it.name === 'opencode.json'));
});

test('buildIndex groups categories, kinds and count', async () => {
  const items = await collectLocalHarness();
  const index = buildIndex(items);
  assert.equal(index.count, items.length);
  for (const cat of CATEGORIES) assert.ok(Array.isArray(index.categories[cat]), `missing category: ${cat}`);
  const total = Object.values(index.categories).reduce((sum, arr) => sum + arr.length, 0);
  assert.equal(total, items.length);
  const byKindTotal = Object.values(index.byKind).reduce((sum, arr) => sum + arr.length, 0);
  assert.equal(byKindTotal, items.length);
  assert.equal(typeof index.generatedAt, 'string');
});

test('searchItems ranks name above text and applies filters', () => {
  const items = [
    { id: 'a', kind: 'skills', source: 'p', name: 'cache-playbook', description: '', category: 'performance', path: 'p/a/SKILL.md', text: 'nothing here' },
    { id: 'b', kind: 'skills', source: 'p', name: 'other', description: '', category: 'performance', path: 'p/b/SKILL.md', text: 'cache' },
    { id: 'c', kind: 'agents', source: 'p', name: 'reviewer', description: 'cache', category: 'agents', path: 'p/c.md', text: '' },
  ];
  const ranked = searchItems(items, 'CACHE');
  assert.ok(ranked.length >= 2);
  assert.equal(ranked[0].id, 'a');
  assert.ok(ranked[0].score > ranked[1].score);
  assert.ok(ranked.every((r) => r.score > 0));

  const byCat = searchItems(items, null, { category: 'agents' });
  assert.equal(byCat.length, 1);
  assert.equal(byCat[0].id, 'c');
  assert.equal(byCat[0].score, 0);

  const byKind = searchItems(items, 'cache', { kind: 'skills' });
  assert.ok(byKind.length === 2 && byKind.every((r) => r.kind === 'skills'));

  const all = searchItems(items, '');
  assert.equal(all.length, 3);
  assert.ok(all.every((r) => r.score === 0));
  assert.equal(searchItems(items, null).length, 3);
});

async function makeCorpusRoot() {
  const rootDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'harness-corpus-'));
  const corpusDir = path.join(rootDir, '.harness-bench', 'corpus');
  await fsp.mkdir(corpusDir, { recursive: true });
  const payload = {
    repo: 'acme/skills',
    license: 'MIT',
    files: [
      { path: 'AGENTS.md', url: 'u1', kind: 'instructions', name: 'AGENTS', description: '', text: 'x' },
      { path: 'skills/t/SKILL.md', url: 'u2', kind: 'skills', name: 't-skill', description: 'unit test', text: 'runs test' },
    ],
  };
  await fsp.writeFile(path.join(corpusDir, 'acme__skills.json'), JSON.stringify(payload), 'utf8');
  return rootDir;
}

test('collectCorpus reads corpus and classifies items', async () => {
  const rootDir = await makeCorpusRoot();
  try {
    const items = await collectCorpus({ rootDir });
    assert.equal(items.length, 2);
    const skill = items.find((it) => it.path === 'skills/t/SKILL.md');
    assert.ok(skill);
    assert.equal(skill.source, 'acme/skills');
    assert.equal(skill.category, 'tests');
    assert.equal(skill.url, 'u2');
    assert.equal(skill.license, 'MIT');
    const instructions = items.find((it) => it.path === 'AGENTS.md');
    assert.ok(instructions);
    assert.equal(instructions.category, 'context');
    assert.equal(instructions.url, 'u1');
    assert.equal(instructions.license, 'MIT');

    const found = searchItems(items, 'test');
    assert.ok(found.some((it) => it.path === 'skills/t/SKILL.md'));
  } finally {
    await fsp.rm(rootDir, { recursive: true, force: true });
  }
});

test('collectAll respects local, corpus, all scopes and rejects invalid ones', async () => {
  const rootDir = await makeCorpusRoot();
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const localOnly = await collectAll({ rootDir, scope: 'local' });
    assert.ok(!localOnly.some((it) => it.source === 'acme/skills'));

    const corpusOnly = await collectAll({ rootDir, scope: 'corpus' });
    assert.equal(corpusOnly.length, 2);
    assert.ok(corpusOnly.every((it) => it.source === 'acme/skills'));

    await fsp.symlink(path.join(repoRoot, 'tasks'), path.join(rootDir, 'tasks'), 'dir');
    await fsp.symlink(path.join(repoRoot, 'harness-packs'), path.join(rootDir, 'harness-packs'), 'dir');
    const allItems = await collectAll({ rootDir, scope: 'all' });
    const localItems = await collectAll({ rootDir, scope: 'local' });
    assert.ok(localItems.length > 0);
    assert.ok(localItems.some((it) => it.source === 'validation'));
    assert.equal(allItems.length, localItems.length + 2);
    assert.ok(allItems.some((it) => it.source === 'acme/skills'));
    assert.equal(new Set(allItems.map((it) => it.id)).size, allItems.length);

    await assert.rejects(() => collectAll({ rootDir, scope: 'invalid' }), /invalid scope/);
  } finally {
    await fsp.rm(rootDir, { recursive: true, force: true });
  }
});
