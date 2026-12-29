import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function tempNotesFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hb-notes-'));
  return path.join(dir, 'notes.json');
}

function readStore(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function assertEq(actual, expected, label) {
  if (actual !== expected) throw new Error(`${label}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
}

function assertDeep(actual, expected, label) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, received ${a}`);
}

async function runNotes(ctx, args, notesFile) {
  const res = await ctx.run(process.execPath, ['bin/notes.js', ...args], { env: { NOTES_FILE: notesFile } });
  return { ...res, stdout: String(res.stdout || '').trim(), stderr: String(res.stderr || '').trim() };
}

function expectOk(res, label) {
  if (!res.ok) throw new Error(`${label}: exit=${res.exitCode} stderr=${JSON.stringify(res.stderr)} stdout=${JSON.stringify(res.stdout)}`);
}

function expectFail(res, pattern, label) {
  if (res.exitCode === 0) throw new Error(`${label}: expected exit code different from 0 (stdout=${JSON.stringify(res.stdout)})`);
  const msg = `${res.stderr}\n${res.stdout}`;
  if (pattern && !pattern.test(msg)) throw new Error(`${label}: message ${JSON.stringify(msg.trim())} does not contain ${pattern}`);
}

async function addNote(ctx, file, args, label) {
  const res = await runNotes(ctx, ['add', ...args], file);
  expectOk(res, label || `add ${args.join(' ')}`);
  return res;
}

export default {
  checks: [
    {
      name: 'compatibility: add, list, and remove without tags',
      weight: 1,
      run: async (ctx) => {
        const file = tempNotesFile();
        let res = await runNotes(ctx, ['list'], file);
        expectOk(res, 'empty list');
        assertEq(res.stdout, 'No notes.', 'empty list');
        res = await addNote(ctx, file, ['Buy', 'milk'], 'add 1');
        assertEq(res.stdout, 'Added #1 Buy milk', 'add 1 stdout');
        res = await addNote(ctx, file, ['Call', 'mom'], 'add 2');
        assertEq(res.stdout, 'Added #2 Call mom', 'add 2 stdout');
        const store = readStore(file);
        assertEq(store.version, 2, 'version after saving');
        assertDeep(store.notes.map((n) => n.tags), [[], []], 'empty tags per note');
        res = await runNotes(ctx, ['list'], file);
        expectOk(res, 'list');
        assertEq(res.stdout, '#1 Buy milk\n#2 Call mom', 'list without tags');
        res = await runNotes(ctx, ['remove', '1'], file);
        expectOk(res, 'remove 1');
        assertEq(res.stdout, 'Removed #1', 'remove stdout');
        res = await runNotes(ctx, ['list'], file);
        expectOk(res, 'list after remove');
        assertEq(res.stdout, '#2 Call mom', 'list after remove');
        res = await runNotes(ctx, ['remove', '99'], file);
        expectFail(res, /not found/i, 'remove nonexistent');
      },
    },
    {
      name: 'add accepts repeated --tag in any position, normalizes and deduplicates',
      weight: 2,
      run: async (ctx) => {
        const file = tempNotesFile();
        let res = await addNote(ctx, file, ['--tag', 'Shopping', 'Buy', 'milk', '--tag', '#URGENT', '--tag', 'Work Now', '--tag', 'shopping'], 'add with tags');
        assertEq(res.stdout, 'Added #1 Buy milk [shopping, urgent, work-now]', 'stdout add with tags');
        res = await addNote(ctx, file, ['Call', 'mom', '--tag', '#urgent'], 'add 2 with tag');
        assertEq(res.stdout, 'Added #2 Call mom [urgent]', 'stdout add 2');
        const store = readStore(file);
        assertEq(store.version, 2, 'version');
        assertEq(store.nextId, 3, 'nextId');
        assertDeep(store.notes[0].tags, ['shopping', 'urgent', 'work-now'], 'note 1 tags');
        assertEq(store.notes[0].text, 'Buy milk', 'note 1 text');
        assertDeep(store.notes[1].tags, ['urgent'], 'note 2 tags');
      },
    },
    {
      name: 'list formats tags and notes without tags',
      weight: 2,
      run: async (ctx) => {
        const file = tempNotesFile();
        await addNote(ctx, file, ['Buy', 'milk', '--tag', 'shopping', '--tag', 'urgent']);
        await addNote(ctx, file, ['Call', 'mom']);
        await addNote(ctx, file, ['Write', 'report', '--tag', 'work']);
        const res = await runNotes(ctx, ['list'], file);
        expectOk(res, 'list');
        assertEq(res.stdout, '#1 Buy milk [shopping, urgent]\n#2 Call mom\n#3 Write report [work]', 'formatted list');
      },
    },
    {
      name: 'list --tag filters with normalization and returns No notes.',
      weight: 2,
      run: async (ctx) => {
        const file = tempNotesFile();
        await addNote(ctx, file, ['Buy', 'milk', '--tag', 'shopping', '--tag', 'urgent']);
        await addNote(ctx, file, ['Call', 'mom']);
        await addNote(ctx, file, ['Write', 'report', '--tag', 'Work Now']);
        let res = await runNotes(ctx, ['list', '--tag', '#SHOPPING'], file);
        expectOk(res, 'list --tag SHOPPING');
        assertEq(res.stdout, '#1 Buy milk [shopping, urgent]', 'shopping filter');
        res = await runNotes(ctx, ['list', '--tag', 'Urgent'], file);
        expectOk(res, 'list --tag Urgent');
        assertEq(res.stdout, '#1 Buy milk [shopping, urgent]', 'urgent filter');
        res = await runNotes(ctx, ['list', '--tag', ' WORK  NOW '], file);
        expectOk(res, 'list --tag WORK NOW');
        assertEq(res.stdout, '#3 Write report [work-now]', 'work-now filter');
        res = await runNotes(ctx, ['list', '--tag', 'unknown'], file);
        expectOk(res, 'list --tag unknown');
        assertEq(res.stdout, 'No notes.', 'filter with no results');
      },
    },
    {
      name: 'tag <id> <tags...> adds without removing and normalizes',
      weight: 2,
      run: async (ctx) => {
        const file = tempNotesFile();
        await addNote(ctx, file, ['Buy', 'milk', '--tag', 'shopping']);
        let res = await runNotes(ctx, ['tag', '1', 'Urgent', '#HOME', 'urgent'], file);
        expectOk(res, 'tag 1');
        assertEq(res.stdout, 'Tagged #1: shopping, urgent, home', 'tag stdout');
        let store = readStore(file);
        assertDeep(store.notes[0].tags, ['shopping', 'urgent', 'home'], 'tags after tag');
        res = await runNotes(ctx, ['list'], file);
        assertEq(res.stdout, '#1 Buy milk [shopping, urgent, home]', 'list after tag');
        res = await runNotes(ctx, ['tag', '99', 'x'], file);
        expectFail(res, /not found/i, 'tag nonexistent id');
        res = await runNotes(ctx, ['tag', 'abc', 'x'], file);
        expectFail(res, /not found/i, 'tag invalid id');
        res = await runNotes(ctx, ['tag', '1'], file);
        expectFail(res, /missing tag/i, 'tag without tags');
        store = readStore(file);
        assertDeep(store.notes[0].tags, ['shopping', 'urgent', 'home'], 'tags after failures');
      },
    },
    {
      name: 'tolerant v1 file migration',
      weight: 2,
      run: async (ctx) => {
        const file = tempNotesFile();
        fs.writeFileSync(file, JSON.stringify({
          version: 1,
          nextId: 5,
          notes: [
            { id: 2, text: 'Old', createdAt: '2024-01-01T00:00:00.000Z' },
            { id: 4, text: 'Older', createdAt: '2024-01-02T00:00:00.000Z' },
          ],
        }), 'utf8');
        let res = await runNotes(ctx, ['list'], file);
        expectOk(res, 'list v1');
        assertEq(res.stdout, '#2 Old\n#4 Older', 'list v1');
        assertEq(readStore(file).version, 1, 'list does not rewrite v1');
        res = await addNote(ctx, file, ['New', '--tag', 'x'], 'add to v1');
        assertEq(res.stdout, 'Added #5 New [x]', 'stdout add to v1');
        let store = readStore(file);
        assertEq(store.version, 2, 'v1 migrated to v2');
        assertEq(store.nextId, 6, 'nextId after add');
        assertDeep(store.notes.map((n) => n.id), [2, 4, 5], 'ids preserved');
        assertDeep(store.notes.map((n) => n.tags), [[], [], ['x']], 'tags after migration');

        const legacyFile = tempNotesFile();
        fs.writeFileSync(legacyFile, JSON.stringify({ notes: [{ id: 7, text: 'Legacy' }] }), 'utf8');
        res = await runNotes(ctx, ['tag', '7', 'Legacy'], legacyFile);
        expectOk(res, 'tag on file without version/nextId');
        assertEq(res.stdout, 'Tagged #7: legacy', 'legacy tag stdout');
        store = readStore(legacyFile);
        assertEq(store.version, 2, 'file without version becomes v2');
        assertEq(store.nextId, 8, 'nextId calculated as max(id)+1');
        assertDeep(store.notes[0].tags, ['legacy'], 'legacy tags');
        res = await runNotes(ctx, ['list'], legacyFile);
        assertEq(res.stdout, '#7 Legacy [legacy]', 'list legacy');
      },
    },
    {
      name: 'tolerant v2: note without tags and extra fields',
      weight: 1,
      run: async (ctx) => {
        const file = tempNotesFile();
        fs.writeFileSync(file, JSON.stringify({
          version: 2,
          nextId: 3,
          notes: [
            { id: 1, text: 'No tags field', createdAt: '2024-01-01T00:00:00.000Z', extra: true },
            { id: 2, text: 'With tags', tags: ['a'], createdAt: '2024-01-01T00:00:00.000Z' },
          ],
        }), 'utf8');
        let res = await runNotes(ctx, ['list'], file);
        expectOk(res, 'list v2');
        assertEq(res.stdout, '#1 No tags field\n#2 With tags [a]', 'tolerant v2 list');
        res = await runNotes(ctx, ['tag', '1', 'b'], file);
        expectOk(res, 'tag on note without tags field');
        assertEq(res.stdout, 'Tagged #1: b', 'tag stdout');
        const store = readStore(file);
        assertDeep(store.notes[0].tags, ['b'], 'created tags');
        assertDeep(store.notes[1].tags, ['a'], 'existing tags preserved');
      },
    },
    {
      name: 'validation errors and invalid file',
      weight: 2,
      run: async (ctx) => {
        const file = tempNotesFile();
        await addNote(ctx, file, ['Note'], 'base add');
        let res = await runNotes(ctx, ['add'], file);
        expectFail(res, /missing note text/i, 'add without text');
        res = await runNotes(ctx, ['add', '--tag', 'x'], file);
        expectFail(res, /missing note text/i, 'add with tag only');
        res = await runNotes(ctx, ['add', 'text', '--tag'], file);
        expectFail(res, /missing tag/i, 'add --tag without value');
        res = await runNotes(ctx, ['add', 'text', '--tag', '#'], file);
        expectFail(res, /invalid tag/i, 'tag #');
        res = await runNotes(ctx, ['add', 'text', '--tag', '   '], file);
        expectFail(res, /invalid tag/i, 'empty tag');
        res = await runNotes(ctx, ['list', '--tag'], file);
        expectFail(res, /missing tag/i, 'list --tag without value');
        res = await runNotes(ctx, ['tag', '1'], file);
        expectFail(res, /missing tag/i, 'tag without tags');

        const badJson = tempNotesFile();
        fs.writeFileSync(badJson, '{broken', 'utf8');
        res = await runNotes(ctx, ['list'], badJson);
        expectFail(res, /invalid notes file/i, 'invalid JSON');
        const noNotes = tempNotesFile();
        fs.writeFileSync(noNotes, JSON.stringify({ version: 2 }), 'utf8');
        res = await runNotes(ctx, ['list'], noNotes);
        expectFail(res, /invalid notes file/i, 'no notes array');
        const v3 = tempNotesFile();
        fs.writeFileSync(v3, JSON.stringify({ version: 3, nextId: 1, notes: [] }), 'utf8');
        res = await runNotes(ctx, ['list'], v3);
        expectFail(res, /unsupported version/i, 'version 3');
      },
    },
    {
      name: 'project tests pass (node --test)',
      weight: 1,
      run: async ({ workspace, run }) => {
        const res = await run(process.execPath, ['--test']);
        if (!res.ok) {
          const details = String(res.stderr || res.stdout || res.error || '').slice(-400);
          throw new Error(`node --test failed (exit=${res.exitCode}): ${details}`);
        }
      },
    },
  ],
};
