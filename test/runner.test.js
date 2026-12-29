import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ROOT_DIR } from '../src/util.js';
import { loadTasks } from '../src/tasks.js';
import { loadProfiles } from '../src/profiles.js';
import { runTrial, buildIsolatedEnv, resolveOpencodeCommand } from '../src/runner.js';

const fakeOpencode = path.join(ROOT_DIR, 'test', 'fixtures', 'fake-opencode.js');

async function setup() {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'hb-runner-'));
  const resultsDir = path.join(tmp, 'results');
  const tempRoot = path.join(tmp, 'tmp');
  await fs.mkdir(tempRoot, { recursive: true });
  const logFile = path.join(tmp, 'fake-log.json');
  return { tmp, resultsDir, tempRoot, logFile };
}

test('resolveOpencodeCommand respects HARNESS_BENCH_OPENCODE', () => {
  const resolved = resolveOpencodeCommand({ HARNESS_BENCH_OPENCODE: '/tmp/fake script.js' });
  assert.equal(resolved.command, process.execPath);
  assert.deepEqual(resolved.prefixArgs, ['/tmp/fake script.js']);
  const resolved2 = resolveOpencodeCommand({ HARNESS_BENCH_OPENCODE: '/tmp/opencode-bin' });
  assert.equal(resolved2.command, '/tmp/opencode-bin');
  assert.deepEqual(resolved2.prefixArgs, []);
});

test('buildIsolatedEnv isolates HOME/XDG and preserves the original XDG_DATA_HOME', () => {
  const runDir = path.join(os.tmpdir(), 'hb-run-x');
  const baseEnv = { HOME: '/home/x', USERPROFILE: 'C:/Users/x', XDG_DATA_HOME: '/data/x', XDG_CONFIG_HOME: '/cfg', OPENCODE_FOO: 'bar', PATH: 'p' };
  const env = buildIsolatedEnv({ runDir, baseEnv });
  assert.equal(env.HOME, path.join(runDir, 'home'));
  assert.equal(env.USERPROFILE, path.join(runDir, 'home'));
  assert.equal(env.XDG_CONFIG_HOME, path.join(runDir, 'xdg', 'config'));
  assert.equal(env.XDG_CACHE_HOME, path.join(runDir, 'xdg', 'cache'));
  assert.equal(env.XDG_STATE_HOME, path.join(runDir, 'xdg', 'state'));
  assert.equal(env.XDG_DATA_HOME, '/data/x');
  assert.equal(env.OPENCODE_DISABLE_CLAUDE_CODE, '1');
  assert.equal(env.OPENCODE_FOO, undefined);
  assert.equal(env.PATH, 'p');
  const env2 = buildIsolatedEnv({ runDir, baseEnv: { HOME: '/home/y', PATH: 'p' } });
  assert.equal(env2.XDG_DATA_HOME, path.join('/home/y', '.local', 'share'));
});

test('runTrial runs fake opencode with isolation, overlay and metrics', async () => {
  const { tmp, resultsDir, tempRoot, logFile } = await setup();
  const seedConfigFile = path.join(tmp, 'seed-opencode.json');
  await fs.writeFile(seedConfigFile, JSON.stringify({ providers: { fake: { name: 'Fake' } } }), 'utf8');
  const tasks = await loadTasks(path.join(ROOT_DIR, 'tasks'));
  const task = tasks.find((t) => t.id === 'greenfield-slugify');
  const profile = { id: 'full-test', name: 'Full Test', components: ['instructions', 'skills', 'agents', 'rules'] };
  const baseEnv = { ...process.env, HARNESS_BENCH_OPENCODE: fakeOpencode, HARNESS_BENCH_OPENCODE_CONFIG: seedConfigFile, FAKE_OPENCODE_LOG: logFile };
  delete baseEnv.FAKE_OPENCODE_SLEEP_MS;
  const record = await runTrial({
    task, profile, model: 'fake/model', repetition: 1, resultsDir, tempRoot, baseEnv,
    initializeGit: false, keepWorkspace: true, runId: 'fixed-run-1',
  });
  assert.equal(record.runId, 'fixed-run-1');
  assert.equal(record.status, 'ok');
  assert.equal(record.exitCode, 0);
  assert.equal(record.model, 'fake/model');
  assert.equal(record.opencodeVersion, 'fake-opencode 0.0.0');
  assert.deepEqual(record.appliedComponents, ['instructions', 'skills', 'agents', 'rules']);
  assert.equal(record.profile.agent, null);
  assert.equal(record.verify.success, true);
  assert.equal(record.verify.score, 1);
  assert.equal(record.diagnosis.firstFailingLayer, null);
  assert.equal(record.diagnosis.signals.noToolCalls, false);
  assert.equal(record.metrics.steps, 1);
  assert.equal(record.metrics.toolCalls, 1);
  assert.equal(record.metrics.tools.write, 1);
  assert.equal(record.metrics.tokens.input, 100);
  assert.equal(record.metrics.tokens.output, 20);
  assert.equal(record.metrics.tokens.reasoning, 5);
  assert.equal(record.metrics.tokens.cacheRead, 50);
  assert.equal(record.metrics.tokens.cacheWrite, 10);
  assert.equal(record.metrics.tokens.total, 185);
  const runDir = path.join(resultsDir, 'runs', 'fixed-run-1');
  assert.ok(await fs.stat(path.join(runDir, 'run.json')));
  assert.ok(await fs.stat(path.join(runDir, 'events.jsonl')));
  assert.ok(await fs.stat(path.join(runDir, 'stderr.log')));
  assert.ok(await fs.stat(path.join(runDir, 'verify.json')));
  const saved = JSON.parse(await fs.readFile(path.join(runDir, 'run.json'), 'utf8'));
  assert.equal(saved.runId, 'fixed-run-1');
  assert.ok(await fs.stat(path.join(runDir, 'workspace', 'src', 'slugify.js')));
  await assert.rejects(() => fs.stat(path.join(tempRoot, 'harness-bench', 'fixed-run-1')));

  const log = JSON.parse(await fs.readFile(logFile, 'utf8'));
  log.files = log.files.map((f) => f.split(path.sep).join('/'));
  assert.deepEqual(log.argv.slice(0, 7), ['run', '--standalone', '--auto', '--archived', '--format', 'json', '--model']);
  assert.equal(log.argv[7], 'fake/model');
  assert.equal(log.argv.includes('--agent'), false);
  assert.ok(log.argv.includes('--title'));
  assert.ok(log.argv[log.argv.length - 1].startsWith(task.prompt));
  assert.equal(log.cwd, path.join(tempRoot, 'harness-bench', 'fixed-run-1', 'workspace'));
  assert.equal(log.agentsMd, true);
  assert.ok(log.files.includes('opencode.json'));
  assert.ok(log.files.includes('.opencode/skills/slugify-playbook/SKILL.md'));
  assert.equal(log.env.OPENCODE_DISABLE_CLAUDE_CODE, '1');
  assert.equal(log.env.HOME, path.join(runDir, 'home'));
  assert.equal(log.env.USERPROFILE, path.join(runDir, 'home'));
  assert.equal(log.env.XDG_CONFIG_HOME, path.join(runDir, 'xdg', 'config'));
  assert.equal(log.env.XDG_CACHE_HOME, path.join(runDir, 'xdg', 'cache'));
  assert.equal(log.env.XDG_STATE_HOME, path.join(runDir, 'xdg', 'state'));
  const origHome = process.env.USERPROFILE || process.env.HOME || os.homedir();
  const origData = process.env.XDG_DATA_HOME || path.join(origHome, '.local', 'share');
  assert.equal(log.env.XDG_DATA_HOME, origData);
  assert.deepEqual(JSON.parse(log.isolatedConfig), { providers: { fake: { name: 'Fake' } } });
  await fs.rm(tmp, { recursive: true, force: true });
});

test('runTrial passes the profile --agent and applies the karpathy-bias overlay', async () => {
  const { tmp, resultsDir, tempRoot, logFile } = await setup();
  const tasks = await loadTasks(path.join(ROOT_DIR, 'tasks'));
  const task = tasks.find((t) => t.id === 'bias-wason-audit');
  const profiles = await loadProfiles(path.join(ROOT_DIR, 'profiles'));
  const profile = profiles.find((p) => p.id === 'karpathy-bias');
  const baseEnv = { ...process.env, HARNESS_BENCH_OPENCODE: fakeOpencode, FAKE_OPENCODE_LOG: logFile };
  delete baseEnv.FAKE_OPENCODE_SLEEP_MS;
  const record = await runTrial({
    task, profile, model: 'fake/model', repetition: 2, resultsDir, tempRoot, baseEnv,
    initializeGit: false, runId: 'fixed-run-agent',
  });
  assert.equal(record.status, 'ok');
  assert.equal(record.profile.agent, 'karpathy-bias');
  assert.deepEqual(record.harnessFiles, ['.opencode/agents/karpathy-bias.md']);
  const log = JSON.parse(await fs.readFile(logFile, 'utf8'));
  log.files = log.files.map((f) => f.split(path.sep).join('/'));
  const idx = log.argv.indexOf('--agent');
  assert.ok(idx >= 0);
  assert.equal(log.argv[idx + 1], 'karpathy-bias');
  assert.ok(log.files.includes('.opencode/agents/karpathy-bias.md'));
  assert.equal(record.verify.success, false);
  assert.ok(record.verify.score < 1);
  await fs.rm(tmp, { recursive: true, force: true });
});

test('runTrial marks timeout when opencode exceeds the limit', async () => {
  const { tmp, resultsDir, tempRoot, logFile } = await setup();
  const tasks = await loadTasks(path.join(ROOT_DIR, 'tasks'));
  const task = tasks.find((t) => t.id === 'greenfield-slugify');
  const profile = { id: 'baseline', name: 'Baseline', components: [] };
  const baseEnv = { ...process.env, HARNESS_BENCH_OPENCODE: fakeOpencode, FAKE_OPENCODE_LOG: logFile, FAKE_OPENCODE_SLEEP_MS: '60000' };
  const record = await runTrial({
    task, profile, model: 'fake/model', repetition: 1, resultsDir, tempRoot, baseEnv,
    initializeGit: false, timeoutMs: 500, runId: 'fixed-run-timeout',
  });
  assert.equal(record.status, 'timeout');
  assert.equal(record.timedOut, true);
  assert.match(record.error, /timeout after 500ms/);
  assert.equal(record.verify.success, false);
  assert.equal(record.verify.score, 0);
  await fs.rm(tmp, { recursive: true, force: true });
});

test('runTrial finishes timeout by fallback even with stdout pipe held by a detached child', async () => {
  const { tmp, resultsDir, tempRoot } = await setup();
  const hangingOpencode = path.join(ROOT_DIR, 'test', 'fixtures', 'hanging-opencode.js');
  const tasks = await loadTasks(path.join(ROOT_DIR, 'tasks'));
  const task = tasks.find((t) => t.id === 'greenfield-slugify');
  const profile = { id: 'baseline', name: 'Baseline', components: [] };
  const baseEnv = { ...process.env, HARNESS_BENCH_OPENCODE: hangingOpencode };
  const started = Date.now();
  const record = await runTrial({
    task, profile, model: 'fake/model', repetition: 1, resultsDir, tempRoot, baseEnv,
    initializeGit: false, timeoutMs: 1500, runId: 'hang-timeout',
  });
  const elapsed = Date.now() - started;
  assert.equal(record.status, 'timeout');
  assert.equal(record.timedOut, true);
  assert.match(record.error, /timeout after 1500ms/);
  // timeout (1.5s) + killFallback (5s) + slack; must not wait for the pipe holder to live 15s
  assert.ok(elapsed < 11000, `late finish: ${elapsed}ms`);
  await fs.rm(tmp, { recursive: true, force: true });
});

test('runTrial applies step and tool call limits (budget)', async () => {
  const { tmp, resultsDir, tempRoot, logFile } = await setup();
  const tasks = await loadTasks(path.join(ROOT_DIR, 'tasks'));
  const task = tasks.find((t) => t.id === 'greenfield-slugify');
  const profile = { id: 'baseline', name: 'Baseline', components: [] };
  const baseEnv = {
    ...process.env, HARNESS_BENCH_OPENCODE: fakeOpencode, FAKE_OPENCODE_LOG: logFile,
    FAKE_OPENCODE_STEPS: '5', FAKE_OPENCODE_VARY_INPUT: '1',
  };
  delete baseEnv.FAKE_OPENCODE_SLEEP_MS;
  const steps = await runTrial({
    task, profile, model: 'fake/model', repetition: 1, resultsDir, tempRoot, baseEnv,
    initializeGit: false, maxSteps: 2, runId: 'budget-steps',
  });
  assert.equal(steps.status, 'budget-exceeded');
  assert.match(steps.error, /max-steps/);
  assert.equal(steps.budgetExceeded.kind, 'max-steps');
  assert.equal(steps.diagnosis.firstFailingLayer, 'control');
  assert.equal(steps.diagnosis.signals.budgetExceeded, true);

  const calls = await runTrial({
    task, profile, model: 'fake/model', repetition: 2, resultsDir, tempRoot, baseEnv,
    initializeGit: false, maxToolCalls: 2, runId: 'budget-tools',
  });
  assert.equal(calls.status, 'budget-exceeded');
  assert.match(calls.error, /max-tool-calls/);
  assert.equal(calls.budgetExceeded.kind, 'max-tool-calls');
  await fs.rm(tmp, { recursive: true, force: true });
});

test('runTrial avoids runId collision and records agent failure', async () => {
  const { tmp, resultsDir, tempRoot, logFile } = await setup();
  const tasks = await loadTasks(path.join(ROOT_DIR, 'tasks'));
  const task = tasks.find((t) => t.id === 'greenfield-csv-summary');
  const profile = { id: 'baseline', name: 'Baseline', components: [] };
  const baseEnv = { ...process.env, HARNESS_BENCH_OPENCODE: fakeOpencode, FAKE_OPENCODE_LOG: logFile, FAKE_OPENCODE_FAIL: '1' };
  delete baseEnv.FAKE_OPENCODE_SLEEP_MS;
  const rec1 = await runTrial({ task, profile, model: 'fake/model', repetition: 1, resultsDir, tempRoot, baseEnv, initializeGit: false, runId: 'dup' });
  const rec2 = await runTrial({ task, profile, model: 'fake/model', repetition: 1, resultsDir, tempRoot, baseEnv, initializeGit: false, runId: 'dup' });
  assert.equal(rec1.runId, 'dup');
  assert.equal(rec2.runId, 'dup-2');
  assert.equal(rec1.status, 'agent-error');
  assert.equal(rec1.exitCode, 3);
  assert.match(rec1.error, /exited with code 3/);
  assert.ok(rec1.verify.score < 1);
  await fs.rm(tmp, { recursive: true, force: true });
});
