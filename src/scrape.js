import path from 'node:path';
import fsp from 'node:fs/promises';
import { ROOT_DIR, ensureDir } from './util.js';

export const SOURCES_FILE = 'configs/harness-sources.json';
export const SCRAPE_KINDS = ['instructions', 'skills', 'agents', 'rules', 'mcp'];

const FALLBACK_SOURCES = [
  { repo: 'anthropics/skills', layer: 'content', taxonomy: 'skills', description: 'Official Anthropic skills' },
  { repo: 'modelcontextprotocol/servers', layer: 'mcp', taxonomy: 'mcp', description: 'Reference MCP servers' },
  { repo: 'Wellux/awesome-agent-skills', layer: 'index', taxonomy: 'skills', description: 'Index of agent skills' },
];

function normalizeSources(list) {
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const repo = typeof item.repo === 'string' ? item.repo.trim() : '';
    if (!repo) continue;
    out.push({
      repo,
      layer: typeof item.layer === 'string' ? item.layer : '',
      taxonomy: typeof item.taxonomy === 'string' ? item.taxonomy : '',
      description: typeof item.description === 'string' ? item.description : '',
    });
  }
  return out;
}

export async function loadSources({ rootDir = ROOT_DIR, layer = null } = {}) {
  let sources = [];
  try {
    const raw = await fsp.readFile(path.join(rootDir, SOURCES_FILE), 'utf8');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.sources) ? parsed.sources : null);
    if (list) sources = normalizeSources(list);
  } catch { sources = []; }
  if (sources.length === 0) sources = normalizeSources(FALLBACK_SOURCES);
  if (layer) sources = sources.filter((s) => s.layer === layer);
  return sources;
}

export function classifyPath(relPath) {
  if (typeof relPath !== 'string') return null;
  const norm = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!norm) return null;
  const base = path.posix.basename(norm);
  const lowerBase = base.toLowerCase();
  const full = `/${norm}`;
  const lowerNorm = norm.toLowerCase();

  if (['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'].includes(base) || lowerNorm === '.github/copilot-instructions.md') {
    return 'instructions';
  }
  if (base === '.cursorrules' || full.includes('/.cursor/rules/') || base === 'opencode.json') {
    return 'rules';
  }
  if (base === 'SKILL.md') return 'skills';
  if ((full.includes('/.claude/agents/') || full.includes('/.opencode/agents/') || full.includes('/agents/')) && lowerBase.endsWith('.md')) {
    return 'agents';
  }
  if (base === 'mcp.json' || base === '.mcp.json' || /^mcp.*\.json$/i.test(base)) {
    return 'mcp';
  }
  return null;
}

export function parseFrontmatter(text) {
  const result = { name: null, description: '' };
  if (typeof text !== 'string') return result;
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) return result;
  const lines = match[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = /^(name|description):\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const key = m[1];
    let value = m[2].trim();
    if (/^[>|][+-]?$/.test(value)) {
      const parts = [];
      let j = i + 1;
      while (j < lines.length && (/^\s+/.test(lines[j]) || lines[j].trim() === '')) {
        parts.push(lines[j].trim());
        j++;
      }
      value = parts.join(value.startsWith('|') ? '\n' : ' ').trim();
      i = j - 1;
    } else if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
      value = value.slice(1, -1);
    }
    if (key === 'name') result.name = value || null;
    else result.description = value;
  }
  return result;
}

function fallbackName(relPath) {
  const base = path.posix.basename(relPath);
  if (base === 'SKILL.md') return path.posix.basename(path.posix.dirname(relPath));
  return base.replace(/\.[^.]+$/, '');
}

function makeHeaders(token) {
  return {
    'User-Agent': 'harness-bench',
    'Accept': 'application/vnd.github+json',
    ...(token ? { Authorization: 'Bearer ' + token } : {}),
  };
}

function makeRateLimitError(status, url) {
  const err = new Error(`GitHub rate-limit (${status}) at ${url}`);
  err.rateLimit = true;
  err.status = status;
  return err;
}

async function request(fetchFn, url, headers, kind) {
  const res = await fetchFn(url, { headers });
  if (res.status === 403 || res.status === 429) throw makeRateLimitError(res.status, url);
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} at ${url}`);
    err.status = res.status;
    throw err;
  }
  return kind === 'json' ? res.json() : res.text();
}

async function getJson(fetchFn, url, headers) {
  return request(fetchFn, url, headers, 'json');
}

async function getText(fetchFn, url, headers) {
  return request(fetchFn, url, headers, 'text');
}

export async function scrapeRepos({
  repos = null,
  rootDir = ROOT_DIR,
  limit = 20,
  outDir,
  fetchFn = globalThis.fetch,
  token = null,
} = {}) {
  let repoList;
  if (Array.isArray(repos)) {
    repoList = repos
      .map((r) => (typeof r === 'string' ? r : (r && typeof r.repo === 'string' ? r.repo : '')))
      .map((s) => s.trim())
      .filter(Boolean);
  } else {
    const sources = await loadSources({ rootDir });
    repoList = sources.map((s) => s.repo);
  }
  if (!outDir) outDir = path.join(rootDir, '.harness-bench', 'corpus');
  await ensureDir(outDir);

  const headers = makeHeaders(token);
  const summary = { repos: [], totalFiles: 0, errors: [] };
  let stopped = false;

  for (const repo of repoList) {
    if (stopped) break;
    const entry = { repo, ok: false, license: null, files: 0 };
    try {
      const meta = await getJson(fetchFn, `https://api.github.com/repos/${repo}`, headers);
      const branch = meta?.default_branch || 'main';
      const license = (meta?.license && (meta.license.spdx_id || meta.license.name)) || null;
      entry.license = license;

      const treeRes = await getJson(fetchFn, `https://api.github.com/repos/${repo}/git/trees/${branch}?recursive=1`, headers);
      const tree = Array.isArray(treeRes?.tree) ? treeRes.tree : [];
      const selected = [];
      for (const node of tree) {
        if (!node || node.type !== 'blob' || typeof node.path !== 'string') continue;
        const kind = classifyPath(node.path);
        if (!kind) continue;
        selected.push({ path: node.path, kind });
        if (selected.length >= limit) break;
      }

      const [owner, name] = repo.split('/');
      const files = [];
      for (const item of selected) {
        const encodedPath = item.path.split('/').map(encodeURIComponent).join('/');
        const url = `https://raw.githubusercontent.com/${repo}/${branch}/${encodedPath}`;
        const text = await getText(fetchFn, url, headers);
        const fm = parseFrontmatter(text);
        files.push({
          repo,
          license,
          path: item.path,
          url,
          kind: item.kind,
          name: fm.name || fallbackName(item.path),
          description: fm.description || '',
          text,
        });
      }

      const file = path.join(outDir, `${owner}__${name}.json`);
      await fsp.writeFile(file, JSON.stringify({ repo, license, files }, null, 2) + '\n', 'utf8');
      entry.ok = true;
      entry.files = files.length;
      summary.totalFiles += files.length;
    } catch (err) {
      entry.error = err.message;
      summary.errors.push(`${repo}: ${err.message}`);
      if (err && err.rateLimit) stopped = true;
    }
    summary.repos.push(entry);
  }

  return summary;
}
