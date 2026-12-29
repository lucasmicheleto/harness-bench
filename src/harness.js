import fsp from 'node:fs/promises';
import path from 'node:path';
import { ROOT_DIR, exists, listFilesRecursive } from './util.js';

export const TASK_KINDS = ['greenfield', 'brownfield', 'bias'];

export const CATEGORIES = [
  'context',
  'implementation',
  'tests',
  'documentation',
  'performance',
  'reasoning',
  'rules',
  'agents',
  'integration',
  'generic',
];

export const KINDS = ['instructions', 'skills', 'agents', 'rules'];

const KEYWORDS = [
  ['tests', ['test', 'tests', 'review', 'edge-case', 'edge case', 'border']],
  ['performance', ['cache', 'ttl', 'perf', 'performance', 'memory']],
  ['documentation', ['doc', 'docs', 'readme', 'explain']],
  ['reasoning', ['reasoning', 'audit', 'wason', 'bias', 'tradeoff', 'blanket']],
  ['integration', ['mcp', 'integration', 'api', 'tool']],
  ['implementation', ['slug', 'count', 'word', 'csv', 'summarize', 'parse', 'implement', 'create']],
];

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

export function categorize(text) {
  const lower = String(text ?? '').toLowerCase();
  for (const [category, words] of KEYWORDS) {
    if (words.some((word) => lower.includes(word))) return category;
  }
  return 'generic';
}

function fallbackName(relPath) {
  const base = path.posix.basename(relPath);
  if (base === 'SKILL.md') return path.posix.basename(path.posix.dirname(relPath));
  if (base === 'AGENTS.md') return 'AGENTS';
  return base.replace(/\.[^.]+$/, '');
}

function makeItem({ kind, source, relPath, raw, frontmatter }) {
  let name;
  let description = '';
  if (kind === 'rules') {
    name = 'opencode.json';
  } else {
    name = frontmatter.name || fallbackName(relPath);
    description = frontmatter.description || '';
  }
  let category;
  if (kind === 'instructions') category = 'context';
  else if (kind === 'rules') category = 'rules';
  else if (kind === 'agents') category = 'agents';
  else category = categorize(`${name} ${description} ${raw}`);
  return {
    id: `${source}:${kind}:${name}`,
    kind,
    source,
    name,
    description,
    category,
    path: relPath,
    text: raw,
  };
}

async function readTextFile(fullPath) {
  try { return await fsp.readFile(fullPath, 'utf8'); } catch { return null; }
}

async function collectFromRoot({ rootDir, rootPath, source, basePrefix }) {
  const files = await listFilesRecursive(rootPath, { baseDir: rootDir });
  const items = [];
  for (const relPath of files) {
    const fullPath = path.join(rootDir, relPath);
    const raw = await readTextFile(fullPath);
    if (raw === null) continue;
    const basename = path.posix.basename(relPath);
    const frontmatterBlock = parseFrontmatter(raw);
    let fmRaw = '';
    if (basename.endsWith('.md')) {
      const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw);
      if (m) fmRaw = m[1];
    }
    const fmInfo = { ...frontmatterBlock, raw: fmRaw };
    let kind = null;
    if (basename === 'AGENTS.md') kind = 'instructions';
    else if (basename === 'opencode.json') kind = 'rules';
    else if (relPath.includes('/skills/') || basename === 'SKILL.md') kind = 'skills';
    else if (relPath.includes('/agents/') || (basename.endsWith('.md') && /^mode:/m.test(fmRaw))) kind = 'agents';
    if (!kind) continue;
    if (basename === 'opencode.json') {
      items.push({ id: `${source}:rules:opencode.json`, kind, source, name: 'opencode.json', description: '', category: 'rules', path: `${basePrefix}${relPath}`, text: raw });
      continue;
    }
    const item = makeItem({ kind, source, relPath: `${basePrefix}${relPath}`, raw, frontmatter: fmInfo });
    items.push(item);
  }
  return items;
}

export async function collectLocalHarness({ rootDir = ROOT_DIR } = {}) {
  const items = [];
  const tasksDir = path.join(rootDir, 'tasks');
  let taskEntries = [];
  try { taskEntries = await fsp.readdir(tasksDir, { withFileTypes: true }); } catch { taskEntries = []; }
  const seenIds = new Set();
  for (const entry of taskEntries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const harnessDir = path.join(tasksDir, entry.name, 'harness');
    if (!(await exists(harnessDir))) continue;
    let source = entry.name;
    try {
      const meta = JSON.parse(await fsp.readFile(path.join(tasksDir, entry.name, 'task.json'), 'utf8'));
      if (typeof meta.id === 'string' && meta.id) source = meta.id;
    } catch { /* use directory name */ }
    const taskItems = await collectFromRoot({ rootDir, rootPath: harnessDir, source, basePrefix: '' });
    for (const item of taskItems) {
      let id = item.id;
      let n = 1;
      while (seenIds.has(id)) id = `${item.id}#${++n}`;
      seenIds.add(id);
      items.push({ ...item, id });
    }
  }
  const packsDir = path.join(rootDir, 'harness-packs');
  let packEntries = [];
  try { packEntries = await fsp.readdir(packsDir, { withFileTypes: true }); } catch { packEntries = []; }
  for (const entry of packEntries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const packDir = path.join(packsDir, entry.name);
    const source = entry.name;
    const packItems = await collectFromRoot({ rootDir, rootPath: packDir, source, basePrefix: '' });
    for (const item of packItems) {
      let id = item.id;
      let n = 1;
      while (seenIds.has(id)) id = `${item.id}#${++n}`;
      seenIds.add(id);
      items.push({ ...item, id });
    }
  }
  return items;
}

export async function collectCorpus({ rootDir = ROOT_DIR } = {}) {
  const corpusDir = path.join(rootDir, '.harness-bench', 'corpus');
  let entries;
  try {
    entries = await fsp.readdir(corpusDir, { withFileTypes: true });
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    throw err;
  }
  const items = [];
  const seenIds = new Set();
  const files = entries
    .filter((e) => e.isFile() && e.name.endsWith('.json') && e.name !== 'index.json')
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of files) {
    let parsed;
    try {
      parsed = JSON.parse(await fsp.readFile(path.join(corpusDir, entry.name), 'utf8'));
    } catch {
      continue;
    }
    if (!parsed || typeof parsed !== 'object' || typeof parsed.repo !== 'string' || !Array.isArray(parsed.files)) continue;
    for (const file of parsed.files) {
      if (!file || typeof file !== 'object') continue;
      const relPath = String(file.path ?? '');
      const kind = String(file.kind ?? '');
      const base = path.posix.basename(relPath);
      const fallback = base === 'SKILL.md' ? path.posix.basename(path.posix.dirname(relPath)) : base.replace(/\.[^.]+$/, '');
      const name = file.name || fallback;
      const description = file.description || '';
      let category;
      if (kind === 'instructions') category = 'context';
      else if (kind === 'rules') category = 'rules';
      else if (kind === 'agents') category = 'agents';
      else if (kind === 'mcp') category = 'integration';
      else category = categorize(`${file.name || ''} ${file.description || ''} ${file.text || ''}`);
      const baseId = `${parsed.repo}:${relPath}`;
      let id = baseId;
      let n = 1;
      while (seenIds.has(id)) id = `${baseId}#${++n}`;
      seenIds.add(id);
      items.push({
        id,
        kind,
        source: parsed.repo,
        name,
        description,
        category,
        path: relPath,
        url: file.url || null,
        license: (file.license || parsed.license) || null,
        text: file.text || '',
      });
    }
  }
  return items;
}

export async function collectAll({ rootDir = ROOT_DIR, scope = 'all' } = {}) {
  if (scope === 'local') return collectLocalHarness({ rootDir });
  if (scope === 'corpus') return collectCorpus({ rootDir });
  if (scope !== 'all') throw new Error(`invalid scope: ${scope}`);
  const local = await collectLocalHarness({ rootDir });
  const corpus = await collectCorpus({ rootDir });
  const items = [];
  const seenIds = new Set();
  for (const item of [...local, ...corpus]) {
    let id = item.id;
    let n = 1;
    while (seenIds.has(id)) id = `${item.id}#${++n}`;
    seenIds.add(id);
    items.push({ ...item, id });
  }
  return items;
}

export function buildIndex(items) {
  const categories = {};
  for (const cat of CATEGORIES) categories[cat] = [];
  const byKind = {};
  for (const kind of KINDS) byKind[kind] = [];
  for (const item of items) {
    const meta = {
      id: item.id,
      kind: item.kind,
      source: item.source,
      name: item.name,
      description: item.description,
      path: item.path,
      url: item.url || null,
      license: item.license || null,
    };
    if (!categories[item.category]) categories[item.category] = [];
    categories[item.category].push(meta);
    if (!byKind[item.kind]) byKind[item.kind] = [];
    byKind[item.kind].push(meta);
  }
  return {
    generatedAt: new Date().toISOString(),
    count: items.length,
    categories,
    byKind,
  };
}

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let idx = 0;
  while ((idx = haystack.indexOf(needle, idx)) !== -1) {
    count++;
    idx += needle.length;
  }
  return count;
}

export function searchItems(items, query, { category = null, kind = null } = {}) {
  const filtered = items.filter((item) => {
    if (category && item.category !== category) return false;
    if (kind && item.kind !== kind) return false;
    return true;
  });
  const q = query == null ? '' : String(query).trim().toLowerCase();
  if (!q) return filtered.map((item) => ({ ...item, score: 0 }));
  const scored = [];
  for (const item of filtered) {
    const nameScore = countOccurrences(String(item.name || '').toLowerCase(), q) * 3;
    const descriptionScore = countOccurrences(String(item.description || '').toLowerCase(), q) * 2;
    const pathScore = countOccurrences(String(item.path || '').toLowerCase(), q) * 1;
    const textScore = countOccurrences(String(item.text || '').toLowerCase(), q) * 1;
    const score = nameScore + descriptionScore + pathScore + textScore;
    if (score > 0) scored.push({ ...item, score });
  }
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return String(a.name).localeCompare(String(b.name));
  });
  return scored;
}
