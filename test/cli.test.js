import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { ROOT_DIR } from '../src/util.js';

const execFileAsync = promisify(execFile);
const cli = path.join(ROOT_DIR, 'bin', 'harness-bench.js');
const fakeOpencode = path.join(ROOT_DIR, 'test', 'fixtures', 'fake-opencode.js');

async function runCli(args, env = {}) {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [cli, ...args], {
      cwd: ROOT_DIR,
      env: { ...process.env, ...env },
      timeout: 60000,
      maxBuffer: 10 * 1024 * 1024,
    });
    return { code: 0, stdout, stderr };
  } catch (err) {
    return { code: err.code ?? 1, stdout: err.stdout || '', stderr: err.stderr || '' };
  }
}

test('help shows commands and task kinds', async () => {
  const res = await runCli(['help']);
  assert.equal(res.code, 0);
  assert.match(res.stdout, /harness-bench validate/);
  assert.match(res.stdout, /kind:greenfield\|kind:brownfield\|kind:bias/);
});

test('validate returns OK for the project', async () => {
  const res = await runCli(['validate']);
  assert.equal(res.code, 0);
  assert.match(res.stdout, /OK: 13 profiles, 13 tasks/);
  assert.equal(res.stderr.trim(), '');
});

test('list --json lists profiles, tasks and components', async () => {
  const res = await runCli(['list', '--json']);
  assert.equal(res.code, 0);
  const data = JSON.parse(res.stdout);
  assert.equal(data.profiles.length, 13);
  assert.equal(data.tasks.length, 13);
  assert.ok(data.profiles.some((p) => p.id === 'karpathy-bias'));
  assert.ok(data.profiles.some((p) => p.id === 'validation'));
  assert.ok(data.profiles.some((p) => p.id === 'post-edit-hook'));
  const task = data.tasks.find((t) => t.id === 'bias-wason-audit');
  assert.equal(task.kind, 'bias');
  assert.deepEqual(task.components, { instructions: true, skills: true, agents: true, rules: true });
});

test('list in text mode shows profiles and tasks', async () => {
  const res = await runCli(['list']);
  assert.equal(res.code, 0);
  assert.match(res.stdout, /Profiles:/);
  assert.match(res.stdout, /bias-blanket-tradeoff\s+\[bias\]/);
  assert.match(res.stdout, /karpathy-bias/);
});

test('run --dry-run builds the matrix without executing', async () => {
  const res = await runCli(['run', '--task', 'kind:bias', '--profile', 'baseline,karpathy-bias', '--model', 'fake/model', '--reps', '2', '--dry-run']);
  assert.equal(res.code, 0);
  assert.match(res.stdout, /Matrix: 2 tasks x 2 profiles x 1 models x 2 repetitions = 8 executions\./);
  const lines = res.stdout.split(/\r?\n/).filter((l) => l.includes('[dry-run]'));
  assert.equal(lines.length, 8);
  assert.match(lines[0], /bias-blanket-tradeoff.*baseline/);
});

test('run with fake opencode saves results and report works', async () => {
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hb-cli-'));
  const env = { HARNESS_BENCH_OPENCODE: fakeOpencode };
  const res = await runCli(['run', '--task', 'greenfield-slugify', '--profile', 'baseline', '--model', 'fake/model', '--reps', '1', '--out', outDir, '--timeout', '60000'], env);
  assert.equal(res.code, 0, res.stderr + res.stdout);
  assert.match(res.stdout, /Completed: 1 ok, 0 failed/);
  assert.match(res.stdout, /score=100\.0%/);
  const summary = JSON.parse(await fs.readFile(path.join(outDir, 'summary.json'), 'utf8'));
  assert.equal(summary.models.length, 1);
  assert.equal(summary.models[0].runs, 1);
  assert.equal(summary.models[0].overall.rows[0].profileId, 'baseline');
  assert.ok(await fs.stat(path.join(outDir, 'report.md')));
  const runsDir = path.join(outDir, 'runs');
  const runDirs = await fs.readdir(runsDir);
  assert.equal(runDirs.length, 1);
  assert.ok(await fs.stat(path.join(runsDir, runDirs[0], 'run.json')));

  const reportJson = await runCli(['report', '--out', outDir, '--baseline', 'baseline', '--json']);
  assert.equal(reportJson.code, 0);
  const parsed = JSON.parse(reportJson.stdout);
  assert.equal(parsed.models[0].runs, 1);
  const reportMd = await runCli(['report', '--out', outDir]);
  assert.equal(reportMd.code, 0);
  assert.match(reportMd.stdout, /# harness-bench results/);
  await fs.rm(outDir, { recursive: true, force: true });
});

test('run writes progress.json and status displays it', async () => {
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hb-cli-prog-'));
  const env = { HARNESS_BENCH_OPENCODE: fakeOpencode };
  const res = await runCli(['run', '--task', 'greenfield-slugify', '--profile', 'baseline', '--model', 'fake/model', '--reps', '1', '--out', outDir, '--timeout', '60000'], env);
  assert.equal(res.code, 0, res.stderr + res.stdout);
  const prog = JSON.parse(await fs.readFile(path.join(outDir, 'progress.json'), 'utf8'));
  assert.equal(prog.done, 1);
  assert.equal(prog.total, 1);
  assert.equal(prog.current, null);
  assert.equal(prog.results[0].status, 'ok');

  const status = await runCli(['status', '--out', outDir]);
  assert.equal(status.code, 0);
  assert.match(status.stdout, /1\/1 jobs completed/);
  assert.match(status.stdout, /ok=1/);
  const statusJson = await runCli(['status', '--out', outDir, '--json']);
  assert.equal(JSON.parse(statusJson.stdout).done, 1);

  const vazio = await fs.mkdtemp(path.join(os.tmpdir(), 'hb-cli-noprog-'));
  const missing = await runCli(['status', '--out', vazio]);
  assert.equal(missing.code, 1);
  assert.match(missing.stdout, /No progress\.json/);
  await fs.rm(outDir, { recursive: true, force: true });
  await fs.rm(vazio, { recursive: true, force: true });
});

test('usage errors return code 1 with a clear message', async () => {
  const reps = await runCli(['run', '--reps', '0']);
  assert.equal(reps.code, 1);
  assert.match(reps.stderr, /--reps must be a positive integer/);
  const task = await runCli(['run', '--task', 'does-not-exist']);
  assert.equal(task.code, 1);
  assert.match(task.stderr, /Unknown task/);
  const cmd = await runCli(['foo']);
  assert.equal(cmd.code, 1);
  assert.match(cmd.stderr, /Unknown command/);
});
