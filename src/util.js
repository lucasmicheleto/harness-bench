import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function ensureDir(dir) {
  await fsp.mkdir(dir, { recursive: true });
}

export async function exists(p) {
  try { await fsp.access(p); return true; } catch { return false; }
}

export async function readJson(file) {
  return JSON.parse(await fsp.readFile(file, 'utf8'));
}

export async function writeJson(file, value) {
  await ensureDir(path.dirname(file));
  await fsp.writeFile(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

export async function copyDir(src, dest) {
  await ensureDir(path.dirname(dest));
  await fsp.cp(src, dest, { recursive: true });
}

export async function listFilesRecursive(dir, { baseDir = dir } = {}) {
  const out = [];
  async function walk(current) {
    let entries;
    try { entries = await fsp.readdir(current, { withFileTypes: true }); } catch (err) { if (err.code === 'ENOENT') return; throw err; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) out.push(path.relative(baseDir, full).split(path.sep).join('/'));
    }
  }
  await walk(dir);
  return out.sort();
}

export async function hashTree(dir) {
  if (!(await exists(dir))) return null;
  const files = await listFilesRecursive(dir);
  const h = crypto.createHash('sha256');
  for (const rel of files) {
    h.update(rel);
    h.update('\0');
    h.update(await fsp.readFile(path.join(dir, rel)));
    h.update('\0');
  }
  return h.digest('hex');
}

export function toPosix(p) { return p.split(path.sep).join('/'); }
export function sha256(text) { return crypto.createHash('sha256').update(text, 'utf8').digest('hex'); }
export function compactTimestamp(date = new Date()) { return date.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z'); }
export function slugifyId(text) { return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }