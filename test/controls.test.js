import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ROOT_DIR } from '../src/util.js';
import { loadTasks } from '../src/tasks.js';
import { verifyWorkspace } from '../src/verify.js';
import { lintTask } from '../src/lint.js';

const tasksDir = path.join(ROOT_DIR, 'tasks');

// Modelless controls (harness.md section 10): the initial fixture must fail the
// verifier; if it passes, the task is trivial/broken or the verifier does not discriminate.
test('modelless control: initial fixtures fail the verifier', async () => {
  const tasks = await loadTasks(tasksDir);
  assert.equal(tasks.length, 11);
  for (const task of tasks) {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), `hb-ctrl-${task.id}-`));
    try {
      const workspace = path.join(tmp, 'workspace');
      await fs.cp(task.workspaceDir, workspace, { recursive: true });
      const result = await verifyWorkspace({ taskDir: task.dir, workspace, checkTimeoutMs: 20000 });
      assert.equal(result.success, false, `${task.id}: initial fixture must not pass 100%`);
      assert.ok(result.score < 1, `${task.id}: fixture score should be < 1 (got ${result.score})`);
      assert.ok(result.checks.length > 0, `${task.id}: verifier has no checks`);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  }
});

test('harness lint: minimal Tell/Show/Check/Block controls', async () => {
  const tasks = await loadTasks(tasksDir);
  for (const task of tasks) {
    const lint = await lintTask(task.dir);
    assert.deepEqual(lint.errors, [], `${task.id}: ${lint.errors.join('; ')}`);
    assert.deepEqual(lint.warnings, [], `${task.id}: ${lint.warnings.join('; ')}`);
  }
});
