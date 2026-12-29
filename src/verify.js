import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { exists } from './util.js';
import { runCommand } from './proc.js';

export async function loadVerifier(taskDir) {
  const file = path.join(taskDir, 'verify', 'verify.js');
  if (!(await exists(file))) throw new Error(`Verifier missing: ${file}`);
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}-${Math.random()}`);
  const spec = mod.default ?? mod.verifier ?? mod;
  const checks = Array.isArray(spec) ? spec : spec?.checks;
  if (!Array.isArray(checks) || checks.length === 0) {
    throw new Error(`Invalid verifier in ${file}: export default { checks: [...] } with at least 1 check.`);
  }
  const seen = new Set();
  return checks.map((c) => {
    if (!c || typeof c !== 'object') throw new Error('Invalid check (not an object).');
    if (typeof c.name !== 'string' || !c.name.trim()) throw new Error('Check without a name.');
    if (seen.has(c.name)) throw new Error(`Duplicate check: ${c.name}`);
    seen.add(c.name);
    const weight = c.weight === undefined ? 1 : c.weight;
    if (!Number.isFinite(weight) || weight <= 0) throw new Error(`Check ${c.name}: invalid weight.`);
    if (typeof c.run !== 'function') throw new Error(`Check ${c.name}: run must be a function.`);
    return { name: c.name, weight, run: c.run };
  });
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${ms}ms timeout in ${label}`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function verifyWorkspace({ taskDir, workspace, checkTimeoutMs = 30000 } = {}) {
  const checks = await loadVerifier(taskDir);
  const results = [];
  let passedWeight = 0;
  let totalWeight = 0;
  for (const check of checks) {
    totalWeight += check.weight;
    const started = Date.now();
    let passed = false;
    let detail = '';
    try {
      const ctx = {
        workspace,
        taskDir,
        run: (cmd, args = [], opts = {}) => runCommand(cmd, args, {
          cwd: opts.cwd || workspace,
          env: { ...(opts.env || {}), WORKSPACE: workspace },
          timeoutMs: opts.timeoutMs ?? checkTimeoutMs,
        }),
      };
      const value = await withTimeout(Promise.resolve().then(() => check.run(ctx)), checkTimeoutMs, `check ${check.name}`);
      if (value === false) { passed = false; detail = 'returned false'; }
      else { passed = true; detail = typeof value === 'string' ? value : ''; }
    } catch (err) {
      passed = false;
      detail = err && err.message ? String(err.message) : String(err);
    }
    if (passed) passedWeight += check.weight;
    results.push({ name: check.name, weight: check.weight, passed, detail: detail.slice(0, 800), durationMs: Date.now() - started });
  }
  const score = totalWeight > 0 ? passedWeight / totalWeight : 0;
  return {
    score: Math.round(score * 1e6) / 1e6,
    success: totalWeight > 0 && passedWeight === totalWeight,
    passedWeight,
    totalWeight,
    checks: results,
    error: null,
  };
}
