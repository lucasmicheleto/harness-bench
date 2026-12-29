import fsp from 'node:fs/promises';
import path from 'node:path';
import { exists } from './util.js';

export const MAX_AGENTS_BYTES = 4000;

function parseFrontmatter(text) {
  if (!text.startsWith('---')) return null;
  const end = text.indexOf('\n---', 3);
  if (end === -1) return null;
  const block = text.slice(3, end);
  const fields = {};
  for (const line of block.split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (m) fields[m[1]] = m[2].trim();
  }
  return fields;
}

async function listFiles(dir, suffix) {
  const out = [];
  async function walk(current) {
    let entries;
    try { entries = await fsp.readdir(current, { withFileTypes: true }); } catch (err) { if (err.code === 'ENOENT') return; throw err; }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile() && full.endsWith(suffix)) out.push(full);
    }
  }
  await walk(dir);
  return out;
}

// Static lint based on the harness.md guide: short instructions, skills with
// progressive disclosure (valid frontmatter), Tell/Show/Check/Block controls.
export async function lintTask(taskDir) {
  const errors = [];
  const warnings = [];

  const agentsPath = path.join(taskDir, 'harness', 'instructions', 'AGENTS.md');
  if (await exists(agentsPath)) {
    const text = await fsp.readFile(agentsPath, 'utf8');
    const bytes = Buffer.byteLength(text, 'utf8');
    if (bytes > MAX_AGENTS_BYTES) {
      warnings.push(`AGENTS.md has ${bytes} bytes (> ${MAX_AGENTS_BYTES}); consider disclosing details in skills/docs.`);
    }
    if (!/npm test|node --test/.test(text)) {
      warnings.push('AGENTS.md does not mention a test command (completion gate).');
    }
  }

  const rulesPath = path.join(taskDir, 'harness', 'rules', 'opencode.json');
  if (await exists(rulesPath)) {
    let rules = null;
    try {
      rules = JSON.parse(await fsp.readFile(rulesPath, 'utf8'));
    } catch (err) {
      errors.push(`invalid rules/opencode.json: ${err.message}`);
    }
    if (rules) {
      const perms = Array.isArray(rules.permissions) ? rules.permissions : [];
      const hasDeny = (action, pattern) => perms.some((p) => p && p.effect === 'deny' && p.action === action && pattern.test(String(p.resource || '')));
      if (!hasDeny('webfetch', /^\*$/)) warnings.push('rules/opencode.json has no deny for webfetch * (network Block control).');
      if (!hasDeny('websearch', /^\*$/)) warnings.push('rules/opencode.json has no deny for websearch * (network Block control).');
      if (!hasDeny('edit', /^(README\.md|ISSUES\.md|FEATURE\.md|DECISIONS\.template\.md)$/)) {
        warnings.push('rules/opencode.json does not protect specification files from editing.');
      }
      if (!hasDeny('read', /\.env/)) warnings.push('rules/opencode.json has no deny for reading .env* (secrets).');
    }
  }

  for (const file of await listFiles(path.join(taskDir, 'harness', 'skills'), 'SKILL.md')) {
    const text = await fsp.readFile(file, 'utf8');
    const fm = parseFrontmatter(text);
    const rel = path.relative(taskDir, file);
    if (!fm) warnings.push(`${rel}: missing frontmatter.`);
    else {
      if (!fm.name) warnings.push(`${rel}: frontmatter missing "name".`);
      if (!fm.description) warnings.push(`${rel}: frontmatter missing "description" (progressive disclosure depends on it).`);
    }
  }

  for (const file of await listFiles(path.join(taskDir, 'harness', 'agents'), '.md')) {
    const text = await fsp.readFile(file, 'utf8');
    const fm = parseFrontmatter(text);
    const rel = path.relative(taskDir, file);
    if (!fm) { warnings.push(`${rel}: missing frontmatter.`); continue; }
    if (!fm.description) warnings.push(`${rel}: frontmatter missing "description".`);
    if (!fm.mode) warnings.push(`${rel}: frontmatter missing "mode".`);
    if (fm.mode === 'subagent' && !/action:\s*edit[\s\S]*?effect:\s*deny/.test(text)) {
      warnings.push(`${rel}: subagent without edit deny (reviewer must be read-only).`);
    }
  }

  return { errors, warnings };
}
