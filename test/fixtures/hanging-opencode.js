// Test fixture: simulates the Windows timeout-cutoff bug pattern:
// an "opencode" whose detached child holds the stdout pipe open, so that
// the capture 'close' event only happens when the runner fallback triggers.
import { spawn } from 'node:child_process';

if (process.argv.includes('--version')) {
  process.stdout.write('fake-hanging 0.0.0\n');
  process.exit(0);
}

const holder = spawn(process.execPath, ['-e', 'const t=Date.now();setInterval(()=>{ if (Date.now()-t>15000) process.exit(0); }, 200)'], {
  stdio: 'inherit',
  detached: true,
});
holder.unref();

process.stdout.write('{"type":"step_start"}\n');
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => {});
setInterval(() => {}, 1000);
