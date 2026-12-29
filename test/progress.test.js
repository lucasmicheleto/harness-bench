import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { RunProgress, readProgress, formatProgressText, PROGRESS_FILE } from '../src/progress.js';

async function tmpDir() {
  return fs.mkdtemp(path.join(os.tmpdir(), 'hb-prog-'));
}

test('RunProgress writes atomic snapshot with start/beat/finish', async () => {
  const dir = await tmpDir();
  let nowMs = 1_000_000;
  const pw = new RunProgress({ resultsDir: dir, total: 3, now: () => nowMs });
  await pw.start({ index: 1, model: 'm/1', task: 't1', profile: 'baseline', repetition: 1 });
  let snap = await readProgress(dir);
  assert.equal(snap.total, 3);
  assert.equal(snap.done, 0);
  assert.equal(snap.current.task, 't1');
  assert.equal(snap.current.index, 1);

  nowMs += 3000; // greater than the 2s throttle
  await pw.beat({ steps: 2, toolCalls: 4, events: 9, lastEventAtMs: nowMs });
  snap = await readProgress(dir);
  assert.equal(snap.current.steps, 2);
  assert.equal(snap.current.toolCalls, 4);
  assert.equal(snap.current.events, 9);

  nowMs += 45_000;
  await pw.finish({ index: 1, model: 'm/1', task: 't1', profile: 'baseline', repetition: 1 }, {
    runId: 'r1', status: 'ok', durationMs: 45_000, score: 1, totalTokens: 12345,
  });
  snap = await readProgress(dir);
  assert.equal(snap.done, 1);
  assert.equal(snap.current, null);
  assert.equal(snap.counts.ok, 1);
  assert.equal(snap.results[0].runId, 'r1');
  assert.equal(snap.eta.avgJobMs, 45_000);
  assert.equal(snap.eta.remainingMs, 90_000);

  const leftover = (await fs.readdir(dir)).filter((f) => f.endsWith('.tmp'));
  assert.deepEqual(leftover, []);
  await fs.rm(dir, { recursive: true, force: true });
});

test('beat before start is ignored; throttle avoids writing on every event', async () => {
  const dir = await tmpDir();
  let nowMs = 2_000_000;
  const pw = new RunProgress({ resultsDir: dir, total: 2, now: () => nowMs });
  await pw.beat({ steps: 1, toolCalls: 1, events: 2, lastEventAtMs: nowMs });
  assert.equal(await readProgress(dir), null); // nothing written without start

  await pw.start({ index: 1, model: 'm', task: 't', profile: 'p', repetition: 1 });
  const file = path.join(dir, PROGRESS_FILE);
  const first = await fs.readFile(file, 'utf8');
  nowMs += 100; // inside the throttle window
  await pw.beat({ steps: 9, toolCalls: 9, events: 18, lastEventAtMs: nowMs });
  const second = await fs.readFile(file, 'utf8');
  assert.equal(second, first); // file not rewritten
  const snap = pw.snapshot();
  assert.equal(snap.current.steps, 9); // memory updated even without writing
  await fs.rm(dir, { recursive: true, force: true });
});

test('readProgress returns null without a file; formatProgressText handles absent and live cases', async () => {
  const dir = await tmpDir();
  assert.equal(await readProgress(dir), null);
  assert.match(formatProgressText(null), /No progress\.json/);

  const pw = new RunProgress({ resultsDir: dir, total: 2, now: () => 3_000_000 });
  await pw.start({ index: 1, model: 'm/x', task: 'slug', profile: 'full', repetition: 1 });
  await pw.beat({ steps: 3, toolCalls: 5, events: 10, lastEventAtMs: 3_000_000 });
  await pw.finish({ index: 1, model: 'm/x', task: 'slug', profile: 'full', repetition: 1 }, {
    runId: 'rA', status: 'timeout', durationMs: 60_000, score: 0.5, error: 'timeout after 60000ms',
  });
  const snap = await readProgress(dir);
  const text = formatProgressText(snap, { now: () => 3_100_000 });
  assert.match(text, /1\/2 jobs/);
  assert.match(text, /timeout=1/);
  assert.match(text, /Recent:/);
  assert.match(text, /score=50%/);
  assert.match(text, /no job running/);
  await fs.rm(dir, { recursive: true, force: true });
});
