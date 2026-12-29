import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const configUrl = new URL('../configs/harness-sources.json', import.meta.url);

function loadConfig() {
  const raw = readFileSync(configUrl, 'utf8');
  return JSON.parse(raw);
}

test('harness-sources.json is valid JSON with at least 20 sources', () => {
  const config = loadConfig();
  assert.ok(config && typeof config === 'object' && !Array.isArray(config));
  assert.ok(Array.isArray(config.sources));
  assert.ok(config.sources.length >= 20, `expected >= 20 sources, found ${config.sources.length}`);
});

test('all repos follow the owner/name format and there are no duplicates', () => {
  const { sources } = loadConfig();
  const repoPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
  const seen = new Set();

  for (const source of sources) {
    assert.equal(typeof source.repo, 'string', 'repo must be a string');
    assert.match(source.repo, repoPattern, `invalid repo: ${source.repo}`);
    assert.equal(seen.has(source.repo), false, `duplicate repo: ${source.repo}`);
    seen.add(source.repo);
  }
});

test('layers and taxonomies belong to the allowed values', () => {
  const { sources } = loadConfig();
  const allowedLayers = new Set(['content', 'index', 'mcp']);
  const allowedTaxonomies = new Set([
    'skills',
    'agents',
    'instructions',
    'rules',
    'mcp',
    'plugins',
    'workflow',
  ]);

  for (const source of sources) {
    assert.ok(allowedLayers.has(source.layer), `invalid layer: ${source.layer}`);
    assert.ok(allowedTaxonomies.has(source.taxonomy), `invalid taxonomy: ${source.taxonomy}`);
  }
});

test('there are sources in all 3 layers and key repos are present', () => {
  const { sources } = loadConfig();
  const layers = new Set(sources.map((source) => source.layer));
  const repos = new Set(sources.map((source) => source.repo));

  for (const layer of ['content', 'index', 'mcp']) {
    assert.ok(layers.has(layer), `missing layer: ${layer}`);
  }

  for (const repo of [
    'anthropics/skills',
    'modelcontextprotocol/servers',
    'Wellux/awesome-agent-skills',
  ]) {
    assert.ok(repos.has(repo), `missing key repo: ${repo}`);
  }
});

test('every description is a non-empty string', () => {
  const { sources } = loadConfig();

  for (const source of sources) {
    assert.equal(typeof source.description, 'string', `invalid description in ${source.repo}`);
    assert.ok(source.description.trim().length > 0, `empty description in ${source.repo}`);
  }
});
