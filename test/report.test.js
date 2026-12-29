import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { aggregateRuns, formatMarkdown, buildReport, loadRuns, sampleFromRun } from '../src/report.js';

function makeRun({ taskId, kind, profileId, profileName, tokensTotal, wallTimeMs, steps, score, success, status = 'ok', layer = null }) {
  return {
    runId: `run-${profileId}-${taskId}`,
    task: { id: taskId, kind, title: taskId },
    profile: { id: profileId, name: profileName || profileId },
    model: 'test/model',
    status,
    diagnosis: { firstFailingLayer: layer },
    metrics: {
      tokens: { input: 10, output: 5, reasoning: 1, cacheRead: 2, cacheWrite: 1, prompt: 13, completion: 6, total: tokensTotal },
      wallTimeMs,
      activeStepMs: wallTimeMs / 2,
      steps,
      toolCalls: steps,
      cost: 0,
    },
    verify: { score, success },
  };
}

const runs = [
  makeRun({ taskId: 't1', kind: 'greenfield', profileId: 'baseline', profileName: 'Baseline', tokensTotal: 1000, wallTimeMs: 10000, steps: 4, score: 0.8, success: false }),
  makeRun({ taskId: 't1', kind: 'greenfield', profileId: 'full', profileName: 'Full', tokensTotal: 500, wallTimeMs: 5000, steps: 2, score: 1, success: true }),
  makeRun({ taskId: 't2', kind: 'bias', profileId: 'baseline', profileName: 'Baseline', tokensTotal: 2000, wallTimeMs: 20000, steps: 8, score: 1, success: true }),
  makeRun({ taskId: 't2', kind: 'bias', profileId: 'full', profileName: 'Full', tokensTotal: 1000, wallTimeMs: 10000, steps: 4, score: 1, success: true }),
];

test('sampleFromRun extracts metrics and verification', () => {
  const sample = sampleFromRun(runs[0]);
  assert.equal(sample.successRate, 0);
  assert.equal(sample.score, 0.8);
  assert.equal(sample.tokensTotal, 1000);
  assert.equal(sample.tokensPrompt, 13);
  assert.equal(sample.tokensCompletion, 6);
  assert.equal(sample.tokensReasoning, 1);
  assert.equal(sample.wallTimeMs, 10000);
  assert.equal(sample.agentActiveMs, 5000);
  assert.equal(sample.steps, 4);
  assert.equal(sample.toolCalls, 4);
});

test('sampleFromRun does not count a passed verification as success if execution failed', () => {
  const run = makeRun({
    taskId: 't1', kind: 'greenfield', profileId: 'baseline',
    tokensTotal: 100, wallTimeMs: 1000, steps: 1, score: 1, success: true, status: 'timeout',
  });
  const sample = sampleFromRun(run);
  assert.equal(sample.successRate, 0);
  assert.equal(sample.score, 1);
});

test('aggregateRuns computes task-weighted means and deltas vs baseline', () => {
  const summary = aggregateRuns(runs, { baselineProfile: 'baseline' });
  assert.equal(summary.baselineProfile, 'baseline');
  assert.equal(summary.models.length, 1);
  const model = summary.models[0];
  assert.equal(model.model, 'test/model');
  assert.equal(model.runs, 4);
  assert.deepEqual(model.kinds, ['bias', 'greenfield']);
  const rows = model.overall.rows;
  assert.equal(rows.length, 2);
  assert.equal(rows[0].profileId, 'baseline');
  assert.equal(rows[1].profileId, 'full');
  assert.equal(rows[0].tokensTotal, 1500);
  assert.equal(rows[1].tokensTotal, 750);
  assert.equal(rows[1].delta.tokensTotalPct, -50);
  assert.equal(rows[1].delta.tokensInputPct, 0);
  assert.equal(rows[1].delta.wallTimeMsPct, -50);
  assert.equal(rows[1].delta.stepsPct, -50);
  assert.equal(rows[0].score, 0.9);
  assert.equal(rows[1].score, 1);
  assert.equal(rows[1].delta.scorePts, 10);
  assert.equal(rows[0].successRate, 0.5);
  assert.equal(rows[0].successRateStdev, 0.7071);
  assert.equal(rows[0].scoreStdev, 0.1414);
  assert.equal(rows[0].tokensTotalStdev, 707.1068);
  assert.equal(rows[1].successRate, 1);
  assert.equal(rows[1].successRateStdev, 0);
  assert.equal(rows[1].delta.successRatePts, 50);
  assert.equal(rows[0].delta.tokensTotalPct, 0);
  assert.equal(rows[0].tokensTotalMedian, 1500);
  assert.equal(rows[1].tokensTotalMedian, 750);
  assert.equal(rows[0].wallTimeMsMedian, 15000);
  assert.deepEqual(rows[0].statusCounts, { ok: 2 });
  assert.deepEqual(rows[0].diagnosisCounts, { none: 2 });
  const biasRows = model.byKind.bias.rows;
  assert.equal(biasRows[1].delta.tokensTotalPct, -50);
  assert.equal(biasRows[1].delta.scorePts, 0);
  const task1 = model.tasks.find((t) => t.id === 't1');
  assert.equal(task1.kind, 'greenfield');
  assert.equal(task1.rows.length, 2);
  assert.equal(task1.rows[0].successRate, 0);
  assert.equal(task1.rows[1].delta.scorePts, 20);
  assert.equal(task1.rows[1].delta.successRatePts, 100);
  assert.equal(task1.rows[1].delta.tokensTotalPct, -50);
});

test('formatMarkdown renders tables, models and empty state', () => {
  const md = formatMarkdown(aggregateRuns(runs, { baselineProfile: 'baseline' }));
  assert.match(md, /# harness-bench results/);
  assert.match(md, /Baseline: `baseline`/);
  assert.match(md, /## Model `test\/model`/);
  assert.match(md, /\| Profile \| Runs \| Success \(mean ± SD\) \| Score \(mean ± SD\) \| Total tokens \| Tokens SD \|/);
  assert.match(md, /\| Full \| 2 \|/);
  assert.match(md, /n<2/);
  assert.match(md, /### Diagnosis \(first failing layer\)/);
  assert.match(md, /\| Baseline \| ok: 2 \| none: 2 \|/);
  assert.match(md, /### By task/);
  assert.match(md, /### Legend/);
  const empty = formatMarkdown(aggregateRuns([], {}));
  assert.match(empty, /No executions found/);
});

test('aggregateRuns aggregates status and diagnosis when there are failures', () => {
  const withFailure = [
    ...runs,
    makeRun({ taskId: 't1', kind: 'greenfield', profileId: 'full', profileName: 'Full', tokensTotal: 900, wallTimeMs: 9000, steps: 9, score: 0, success: false, status: 'timeout', layer: 'control' }),
  ];
  const summary = aggregateRuns(withFailure, { baselineProfile: 'baseline' });
  const full = summary.models[0].overall.rows.find((r) => r.profileId === 'full');
  assert.deepEqual(full.statusCounts, { ok: 2, timeout: 1 });
  assert.equal(full.diagnosisCounts.control, 1);
  assert.equal(full.tokensTotalMedian, 900);
  assert.equal(full.tokensTotal, 850);
});

test('loadRuns and buildReport write summary.json and report.md', async () => {
  const resultsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hb-report-'));
  assert.deepEqual(await loadRuns(resultsDir), []);
  for (const [dir, run] of [['r1', runs[0]], ['r2', runs[1]]]) {
    await fs.mkdir(path.join(resultsDir, 'runs', dir), { recursive: true });
    await fs.writeFile(path.join(resultsDir, 'runs', dir, 'run.json'), JSON.stringify(run), 'utf8');
  }
  const loaded = await loadRuns(resultsDir);
  assert.equal(loaded.length, 2);
  assert.deepEqual(loaded.map((r) => r.runId).sort(), ['run-baseline-t1', 'run-full-t1']);
  const outDir = path.join(resultsDir, 'out');
  const report = await buildReport({ resultsDir, outDir, baselineProfile: 'baseline' });
  assert.match(report.files.markdown, /report\.md$/);
  assert.match(report.files.summary, /summary\.json$/);
  const summary = JSON.parse(await fs.readFile(report.files.summary, 'utf8'));
  assert.equal(summary.models[0].runs, 2);
  assert.equal(summary.models[0].overall.rows.length, 2);
  assert.equal(summary.models[0].overall.rows[1].delta.tokensTotalPct, -50);
  const md = await fs.readFile(report.files.markdown, 'utf8');
  assert.match(md, /# harness-bench results/);
  assert.equal(md, report.markdown);
  await fs.rm(resultsDir, { recursive: true, force: true });
});
