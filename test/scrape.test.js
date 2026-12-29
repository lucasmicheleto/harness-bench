import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { classifyPath, parseFrontmatter, scrapeRepos, loadSources } from '../src/scrape.js';

test('classifyPath identifies known kinds', () => {
  assert.equal(classifyPath('AGENTS.md'), 'instructions');
  assert.equal(classifyPath('docs/CLAUDE.md'), 'instructions');
  assert.equal(classifyPath('.github/copilot-instructions.md'), 'instructions');
  assert.equal(classifyPath('.cursor/rules/x.mdc'), 'rules');
  assert.equal(classifyPath('.cursorrules'), 'rules');
  assert.equal(classifyPath('opencode.json'), 'rules');
  assert.equal(classifyPath('.opencode/skills/foo/SKILL.md'), 'skills');
  assert.equal(classifyPath('.claude/agents/rev.md'), 'agents');
  assert.equal(classifyPath('mcp.json'), 'mcp');
  assert.equal(classifyPath('.mcp.json'), 'mcp');
  assert.equal(classifyPath('readme.md'), null);
});

test('parseFrontmatter extracts name and description', () => {
  const fm = parseFrontmatter('---\nname: "my-skill"\ndescription: does something useful\n---\n# body\n');
  assert.deepEqual(fm, { name: 'my-skill', description: 'does something useful' });
  assert.deepEqual(parseFrontmatter('# no frontmatter'), { name: null, description: '' });
  assert.deepEqual(parseFrontmatter(null), { name: null, description: '' });
});

test('parseFrontmatter understands multi-line YAML blocks', () => {
  const folded = parseFrontmatter('---\nname: x\ndescription: >\n  line one\n  line two\nother: y\n---\nbody');
  assert.deepEqual(folded, { name: 'x', description: 'line one line two' });
  const literal = parseFrontmatter('---\nname: z\ndescription: |\n  a\n  b\n---\n');
  assert.deepEqual(literal, { name: 'z', description: 'a\nb' });
  const quoted = parseFrontmatter("---\nname: 'n'\ndescription: \"d\"\n---\n");
  assert.deepEqual(quoted, { name: 'n', description: 'd' });
});

function fakeResponse({ status = 200, json, text } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => json,
    text: async () => (text === undefined ? '' : text),
  };
}

test('scrapeRepos with fake fetch writes file and respects limit', async () => {
  const outDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'hb-scrape-'));
  const repo = 'acme/skills';
  const tree = [
    { path: 'AGENTS.md', type: 'blob' },
    { path: 'skills/foo/SKILL.md', type: 'blob' },
    { path: '.claude/agents/rev.md', type: 'blob' },
    { path: 'mcp.json', type: 'blob' },
    { path: 'README.md', type: 'blob' },
    { path: 'skills', type: 'tree' },
  ];
  const contents = {
    'AGENTS.md': '# global rules',
    'skills/foo/SKILL.md': '---\nname: foo-skill\ndescription: skill foo\n---\nbody',
    '.claude/agents/rev.md': '---\nname: reviewer\ndescription: reviews code\n---\nbody',
    'mcp.json': '{"mcpServers":{}}',
    'README.md': 'ignore',
  };
  let calls = 0;
  const fetchFn = async (url, opts) => {
    calls++;
    assert.equal(opts.headers['User-Agent'], 'harness-bench');
    if (url === `https://api.github.com/repos/${repo}`) {
      return fakeResponse({ json: { default_branch: 'main', license: { spdx_id: 'MIT' } } });
    }
    if (url === `https://api.github.com/repos/${repo}/git/trees/main?recursive=1`) {
      return fakeResponse({ json: { tree } });
    }
    const prefix = `https://raw.githubusercontent.com/${repo}/main/`;
    if (url.startsWith(prefix)) {
      const rel = decodeURIComponent(url.slice(prefix.length));
      return fakeResponse({ text: contents[rel] ?? '' });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };
  const summary = await scrapeRepos({ repos: [repo], outDir, limit: 3, fetchFn });
  assert.equal(summary.errors.length, 0);
  assert.equal(summary.totalFiles, 3);
  assert.equal(summary.repos.length, 1);
  assert.equal(summary.repos[0].ok, true);
  assert.equal(summary.repos[0].files, 3);
  assert.equal(summary.repos[0].license, 'MIT');

  const saved = JSON.parse(await fsp.readFile(path.join(outDir, 'acme__skills.json'), 'utf8'));
  assert.equal(saved.repo, repo);
  assert.equal(saved.license, 'MIT');
  assert.equal(saved.files.length, 3);
  assert.deepEqual(saved.files.map((f) => f.kind), ['instructions', 'skills', 'agents']);
  assert.equal(saved.files[1].name, 'foo-skill');
  assert.equal(saved.files[1].description, 'skill foo');
  assert.equal(saved.files[2].name, 'reviewer');
  for (const f of saved.files) {
    assert.ok(f.repo && f.path && f.url && typeof f.text === 'string');
  }
  assert.ok(calls >= 5);
  await fsp.rm(outDir, { recursive: true, force: true });
});

test('scrapeRepos stops on rate-limit and records the error', async () => {
  const outDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'hb-scrape-rl-'));
  let calls = 0;
  const fetchFn = async () => {
    calls++;
    return fakeResponse({ status: 403, json: { message: 'rate limit' } });
  };
  const summary = await scrapeRepos({
    repos: ['a/b', 'c/d'],
    outDir,
    fetchFn,
  });
  assert.ok(summary.errors.length > 0);
  assert.equal(calls, 1);
  assert.equal(summary.totalFiles, 0);
  assert.equal(summary.repos[0].ok, false);
  await fsp.rm(outDir, { recursive: true, force: true });
});

test('loadSources reads temp file, filters by layer and uses fallback', async () => {
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'hb-sources-'));
  await fsp.mkdir(path.join(tmp, 'configs'), { recursive: true });
  await fsp.writeFile(path.join(tmp, 'configs', 'harness-sources.json'), JSON.stringify({
    sources: [
      { repo: 'x/one', layer: 'content', taxonomy: 'skills', description: 'one' },
      { repo: 'y/two', layer: 'mcp', taxonomy: 'mcp', description: 'two' },
    ],
  }), 'utf8');
  const all = await loadSources({ rootDir: tmp });
  assert.equal(all.length, 2);
  assert.equal(all[0].repo, 'x/one');
  const mcp = await loadSources({ rootDir: tmp, layer: 'mcp' });
  assert.equal(mcp.length, 1);
  assert.equal(mcp[0].repo, 'y/two');

  const emptyDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'hb-sources-empty-'));
  const fallback = await loadSources({ rootDir: emptyDir });
  assert.equal(fallback.length, 3);
  assert.ok(fallback.every((s) => s.repo && 'layer' in s && 'taxonomy' in s && 'description' in s));
  const fallbackMcp = await loadSources({ rootDir: emptyDir, layer: 'mcp' });
  assert.equal(fallbackMcp.length, 1);
  await fsp.rm(tmp, { recursive: true, force: true });
  await fsp.rm(emptyDir, { recursive: true, force: true });
});
