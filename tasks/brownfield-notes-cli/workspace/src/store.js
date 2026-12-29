import fs from 'node:fs';
import path from 'node:path';

export function resolveNotesFile({ env = process.env, cwd = process.cwd() } = {}) {
  return env.NOTES_FILE ? path.resolve(cwd, env.NOTES_FILE) : path.join(cwd, 'notes.json');
}

export function emptyStore() {
  return { version: 1, nextId: 1, notes: [] };
}

export function loadStore(file) {
  if (!fs.existsSync(file)) return emptyStore();
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`invalid notes file: ${err.message}`);
  }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.notes)) {
    throw new Error('invalid notes file');
  }
  const notes = raw.notes.map((n) => ({
    id: n.id,
    text: String(n.text ?? ''),
    createdAt: n.createdAt ?? null,
  }));
  const maxId = notes.reduce((max, n) => Math.max(max, Number(n.id) || 0), 0);
  const nextId = Number.isInteger(raw.nextId) && raw.nextId > 0 ? raw.nextId : maxId + 1;
  return { version: 1, nextId, notes };
}

export function saveStore(file, store) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(store, null, 2) + '\n', 'utf8');
}
