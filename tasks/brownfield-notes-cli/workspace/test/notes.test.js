import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { formatNote, formatList } from '../src/format.js';
import { loadStore, saveStore } from '../src/store.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const bin = path.join(here, '..', 'bin', 'notes.js');

function runNotes(args, notesFile) {
  return spawnSync(process.execPath, [bin, ...args], {
    encoding: 'utf8',
    env: { ...process.env, NOTES_FILE: notesFile },
  });
}

function tempFile(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-test-'));
  return path.join(dir, name);
}

test('basic formatNote and formatList', () => {
  assert.equal(formatNote({ id: 1, text: 'Buy milk' }), '#1 Buy milk');
  assert.equal(formatList([]), 'No notes.');
  assert.equal(formatList([{ id: 1, text: 'A' }, { id: 2, text: 'B' }]), '#1 A\n#2 B');
});

test('add, list, and remove via CLI', () => {
  const file = tempFile('notes.json');
  let res = runNotes(['add', 'Buy', 'milk'], file);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout.trim(), 'Added #1 Buy milk');
  res = runNotes(['add', 'Call', 'mom'], file);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout.trim(), 'Added #2 Call mom');
  res = runNotes(['list'], file);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout.trim(), '#1 Buy milk\n#2 Call mom');
  res = runNotes(['remove', '1'], file);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout.trim(), 'Removed #1');
  res = runNotes(['list'], file);
  assert.equal(res.stdout.trim(), '#2 Call mom');
  res = runNotes(['remove', '99'], file);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /not found/i);
  res = runNotes(['remove', 'abc'], file);
  assert.equal(res.status, 1);
});

test('loadStore and saveStore preserve data', () => {
  const file = tempFile('notes.json');
  const store = loadStore(file);
  assert.deepEqual(store, { version: 1, nextId: 1, notes: [] });
  store.notes.push({ id: 1, text: 'X', createdAt: '2025-01-01T00:00:00.000Z' });
  store.nextId = 2;
  saveStore(file, store);
  const loaded = loadStore(file);
  assert.deepEqual(loaded, store);
});
