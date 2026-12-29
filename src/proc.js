import { spawn } from 'node:child_process';

export function killProcessTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    try { const k = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); if (k.unref) k.unref(); } catch {}
  } else {
    try { child.kill('SIGKILL'); } catch {}
  }
}

export function runCommand(command, args = [], { cwd, env, timeoutMs = 30000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...(env || {}) },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    const timer = setTimeout(() => { timedOut = true; killProcessTree(child); }, timeoutMs);
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ...result, stdout, stderr, timedOut });
    };
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (err) => finish({ ok: false, exitCode: null, signal: null, error: err.message }));
    child.on('close', (code, signal) => finish({
      ok: code === 0 && !timedOut,
      exitCode: code,
      signal: signal || null,
      error: timedOut ? `timeout after ${timeoutMs}ms` : (code === 0 ? null : `exit code ${code}`),
    }));
  });
}
