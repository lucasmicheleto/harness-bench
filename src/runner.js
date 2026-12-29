import fsp from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { ensureDir, exists, writeJson, hashTree, compactTimestamp } from './util.js';
import { applyHarness } from './tasks.js';
import { verifyWorkspace } from './verify.js';
import { summarizeEventStream } from './metrics.js';
import { diagnoseEventStream } from './diagnose.js';
import { runCommand, killProcessTree } from './proc.js';

const isJsFile = (p) => /\.(mjs|cjs|js)$/i.test(p);

const ENV_NOTE = [
  '',
  '',
  '## Environment',
  '- The working directory is the project root (current cwd). Use ONLY paths relative to it (e.g. src/app.js).',
  '- The paths /workspace and C:\\workspace do not exist. Writing outside the project root is not verified and counts as a failure.',
].join('\n');

export function resolveOpencodeCommand(baseEnv = process.env) {
  const override = baseEnv.HARNESS_BENCH_OPENCODE;
  if (override) {
    if (isJsFile(override)) return { command: process.execPath, prefixArgs: [override], display: override };
    return { command: override, prefixArgs: [], display: override };
  }
  if (process.platform === 'win32') {
    const candidates = [];
    if (baseEnv.APPDATA) candidates.push(path.join(baseEnv.APPDATA, 'npm', 'node_modules', '@opencode', 'cli', 'bin', 'opencode.exe'));
    const where = spawnSync('where.exe', ['opencode.exe'], { encoding: 'utf8', windowsHide: true });
    if (where.status === 0) {
      for (const line of String(where.stdout || '').split(/\r?\n/)) {
        const l = line.trim();
        if (l) candidates.push(l);
      }
    }
    for (const c of candidates) if (existsSync(c)) return { command: c, prefixArgs: [], display: c };
    return { command: 'opencode.cmd', prefixArgs: [], display: 'opencode.cmd' };
  }
  return { command: 'opencode', prefixArgs: [], display: 'opencode' };
}

export function getOpencodeVersion(resolved = resolveOpencodeCommand(), env = process.env) {
  try {
    const res = spawnSync(resolved.command, [...resolved.prefixArgs, '--version'], { encoding: 'utf8', env, timeout: 15000, windowsHide: true });
    if (res.status === 0) return String(res.stdout || '').trim() || null;
  } catch { /* ignore */ }
  return null;
}

export function buildIsolatedEnv({ runDir, baseEnv = process.env }) {
  const env = { ...baseEnv };
  const origHome = baseEnv.USERPROFILE || baseEnv.HOME || os.homedir();
  const origDataParent = baseEnv.XDG_DATA_HOME || path.join(origHome, '.local', 'share');
  for (const key of Object.keys(env)) {
    if (/^OPENCODE_/i.test(key) || /^XDG_/i.test(key) || /^(HOME|USERPROFILE)$/i.test(key)) delete env[key];
  }
  const home = path.join(runDir, 'home');
  env.HOME = home;
  env.USERPROFILE = home;
  env.XDG_CONFIG_HOME = path.join(runDir, 'xdg', 'config');
  env.XDG_CACHE_HOME = path.join(runDir, 'xdg', 'cache');
  env.XDG_STATE_HOME = path.join(runDir, 'xdg', 'state');
  env.XDG_DATA_HOME = origDataParent;
  env.OPENCODE_DISABLE_CLAUDE_CODE = '1';
  env.OPENCODE_DISABLE_CLAUDE_CODE_PROMPT = '1';
  env.NO_COLOR = '1';
  return env;
}

function spawnOpencodeCapture({ resolved, args, cwd, env, timeoutMs, maxSteps = 0, maxToolCalls = 0, onActivity = null }) {
  return new Promise((resolve) => {
    const startTimeMs = Date.now();
    let child;
    try {
      child = spawn(resolved.command, [...resolved.prefixArgs, ...args], {
        cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
      });
    } catch (err) {
      resolve({ startTimeMs, endTimeMs: Date.now(), stdout: '', stderr: '', exitCode: null, signal: null, timedOut: false, budgetExceeded: null, spawnError: err.message });
      return;
    }
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    let budgetExceeded = null;
    let stepCount = 0;
    let toolCallCount = 0;
    let eventCount = 0;
    let stdoutPending = '';
    let killFallback = null;
    const triggerBudget = (kind, count) => {
      if (budgetExceeded || settled) return;
      budgetExceeded = { kind, limit: kind === 'max-steps' ? maxSteps : maxToolCalls, count };
      killProcessTree(child);
      killFallback = setTimeout(() => finish({ exitCode: null, signal: 'SIGKILL', spawnError: null }), 5000);
      if (killFallback.unref) killFallback.unref();
    };
    const inspectLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let ev;
      try { ev = JSON.parse(trimmed); } catch { return; }
      eventCount++;
      if (ev?.type === 'step_finish') {
        stepCount++;
        if (maxSteps > 0 && stepCount > maxSteps) triggerBudget('max-steps', stepCount);
      } else if (ev?.type === 'tool_use') {
        toolCallCount++;
        if (maxToolCalls > 0 && toolCallCount > maxToolCalls) triggerBudget('max-tool-calls', toolCallCount);
      }
      if (onActivity) {
        try { onActivity({ steps: stepCount, toolCalls: toolCallCount, events: eventCount, lastEventAtMs: Date.now() }); } catch { /* never crash the run */ }
      }
    };
    const inspectChunk = (chunk) => {
      stdoutPending += chunk;
      let idx;
      while ((idx = stdoutPending.indexOf('\n')) >= 0) {
        const line = stdoutPending.slice(0, idx);
        stdoutPending = stdoutPending.slice(idx + 1);
        inspectLine(line);
      }
    };
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (killFallback) clearTimeout(killFallback);
      resolve({ startTimeMs, endTimeMs: Date.now(), stdout, stderr, timedOut, budgetExceeded, ...result });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killProcessTree(child);
      killFallback = setTimeout(() => finish({ exitCode: null, signal: 'SIGKILL', spawnError: null }), 5000);
      if (killFallback.unref) killFallback.unref();
    }, timeoutMs);
    child.stdout.on('data', (d) => {
      const chunk = d.toString();
      stdout += chunk;
      inspectChunk(chunk);
    });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (err) => finish({ exitCode: null, signal: null, spawnError: err.message }));
    child.on('close', (code, signal) => {
      if (stdoutPending.trim()) inspectLine(stdoutPending);
      stdoutPending = '';
      finish({ exitCode: code, signal: signal || null, spawnError: null });
    });
  });
}

async function initGit(workspace) {
  const init = await runCommand('git', ['init', '-q'], { cwd: workspace, timeoutMs: 15000 });
  if (!init.ok) return false;
  const add = await runCommand('git', ['add', '-A'], { cwd: workspace, timeoutMs: 15000 });
  if (!add.ok) return false;
  const commit = await runCommand('git', [
    '-c', 'user.name=harness-bench', '-c', 'user.email=bench@local', '-c', 'commit.gpgsign=false',
    'commit', '-q', '-m', 'initial state',
  ], { cwd: workspace, timeoutMs: 15000 });
  return commit.ok;
}

function errorVerify(err) {
  return { score: 0, success: false, passedWeight: 0, totalWeight: 0, checks: [], error: err && err.message ? String(err.message) : String(err) };
}

export async function runTrial({
  task, profile, model, repetition = 1, resultsDir,
  timeoutMs = 300000, maxSteps = 0, maxToolCalls = 0, keepWorkspace = false, tempRoot = os.tmpdir(),
  baseEnv = process.env, opencodeVersion, initializeGit = true, runId: explicitRunId, onActivity = null,
} = {}) {
  if (!task || !profile || !model || !resultsDir) throw new Error('runTrial requires task, profile, model and resultsDir');
  const runsDir = path.join(resultsDir, 'runs');
  await ensureDir(runsDir);
  const baseId = explicitRunId || `${compactTimestamp()}-${task.id}-${profile.id}-r${repetition}`;
  let runId = baseId;
  let n = 2;
  while (await exists(path.join(runsDir, runId))) runId = `${baseId}-${n++}`;
  const runDir = path.join(runsDir, runId);
  const tempDir = path.join(tempRoot, 'harness-bench', runId);
  const workspace = path.join(tempDir, 'workspace');
  await ensureDir(runDir);
  const startedAt = new Date();
  const startedMs = startedAt.getTime();
  try {
    await ensureDir(path.dirname(workspace));
    await fsp.cp(task.workspaceDir, workspace, { recursive: true });
    const fixtureHash = await hashTree(task.workspaceDir);
    const overlay = await applyHarness({ taskDir: task.dir, profile, workspace });
    const gitInitialized = initializeGit ? await initGit(workspace) : false;

    const resolved = resolveOpencodeCommand(baseEnv);
    const env = buildIsolatedEnv({ runDir, baseEnv });
    await ensureDir(env.HOME);
    const configDir = path.join(runDir, 'xdg', 'config');
    await ensureDir(configDir);
    await ensureDir(path.join(runDir, 'xdg', 'cache'));
    await ensureDir(path.join(runDir, 'xdg', 'state'));
    if (baseEnv.HARNESS_BENCH_OPENCODE_CONFIG) {
      const sourceConfig = path.resolve(baseEnv.HARNESS_BENCH_OPENCODE_CONFIG);
      const isolatedConfigDir = path.join(configDir, 'opencode');
      await ensureDir(isolatedConfigDir);
      await fsp.copyFile(sourceConfig, path.join(isolatedConfigDir, 'opencode.json'));
    }

    const version = opencodeVersion !== undefined ? opencodeVersion : getOpencodeVersion(resolved, env);
    const effectiveTimeoutMs = task.timeoutMs ?? timeoutMs;
    const args = [
      'run', '--standalone', '--auto', '--archived', '--format', 'json',
      '--model', model,
      ...(profile.agent ? ['--agent', profile.agent] : []),
      '--title', `bench:${task.id}:${profile.id}:r${repetition}`,
      task.prompt + ENV_NOTE,
    ];
    const capture = await spawnOpencodeCapture({
      resolved, args, cwd: workspace, env, timeoutMs: effectiveTimeoutMs, maxSteps, maxToolCalls, onActivity,
    });
    await fsp.writeFile(path.join(runDir, 'events.jsonl'), capture.stdout, 'utf8');
    await fsp.writeFile(path.join(runDir, 'stderr.log'), capture.stderr, 'utf8');

    const metrics = summarizeEventStream(capture.stdout, { startTimeMs: capture.startTimeMs, endTimeMs: capture.endTimeMs });
    let verify;
    try {
      verify = await verifyWorkspace({ taskDir: task.dir, workspace });
    } catch (err) {
      verify = errorVerify(err);
    }
    await writeJson(path.join(runDir, 'verify.json'), verify);

    let status = 'ok';
    let error = null;
    if (capture.budgetExceeded) {
      status = 'budget-exceeded';
      error = `budget exceeded: ${capture.budgetExceeded.kind} (${capture.budgetExceeded.count} > ${capture.budgetExceeded.limit})`;
    }
    else if (capture.timedOut) { status = 'timeout'; error = `timeout after ${effectiveTimeoutMs}ms`; }
    else if (capture.spawnError) { status = 'spawn-error'; error = capture.spawnError; }
    else if (capture.exitCode !== 0) { status = 'agent-error'; error = `opencode exited with code ${capture.exitCode}`; }
    const diagnosis = diagnoseEventStream(capture.stdout, { status, error, verify });

    const finishedAt = new Date();
    const record = {
      schemaVersion: 1,
      runId,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      durationMs: finishedAt.getTime() - startedMs,
      task: { id: task.id, kind: task.kind, title: task.title },
      profile: { id: profile.id, name: profile.name || profile.id, components: profile.components || [], agent: profile.agent || null },
      appliedComponents: overlay.appliedComponents,
      skippedComponents: overlay.skippedComponents,
      harnessFiles: overlay.harnessFiles,
      fixtureHash,
      gitInitialized,
      model,
      repetition,
      opencodeVersion: version,
      command: [resolved.display, ...args.slice(0, -1), '<prompt>'],
      status,
      exitCode: capture.exitCode,
      signal: capture.signal,
      timedOut: capture.timedOut,
      spawnError: capture.spawnError,
      budgetExceeded: capture.budgetExceeded,
      timeoutMs: effectiveTimeoutMs,
      maxSteps: maxSteps || 0,
      maxToolCalls: maxToolCalls || 0,
      metrics,
      verify,
      diagnosis,
      error,
      paths: { events: 'events.jsonl', stderr: 'stderr.log', verify: 'verify.json' },
    };
    await writeJson(path.join(runDir, 'run.json'), record);

    if (keepWorkspace) {
      const keepDir = path.join(runDir, 'workspace');
      await fsp.rm(keepDir, { recursive: true, force: true });
      await fsp.cp(workspace, keepDir, { recursive: true });
    }
    return record;
  } finally {
    await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
