import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ROOT_DIR } from '../src/util.js';
import { loadTasks, selectTasks, listHarnessFiles, applyHarness } from '../src/tasks.js';
import { loadProfiles, selectProfiles } from '../src/profiles.js';
import { verifyWorkspace, loadVerifier } from '../src/verify.js';

const tasksDir = path.join(ROOT_DIR, 'tasks');
const profilesDir = path.join(ROOT_DIR, 'profiles');

async function tempDir(prefix) {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

test('loadTasks loads the 11 tasks and valid kinds', async () => {
  const tasks = await loadTasks(tasksDir);
  assert.equal(tasks.length, 11);
  const kinds = tasks.map((t) => t.kind);
  assert.equal(kinds.filter((k) => k === 'greenfield').length, 7);
  assert.equal(kinds.filter((k) => k === 'brownfield').length, 2);
  assert.equal(kinds.filter((k) => k === 'bias').length, 2);
  for (const t of tasks) {
    assert.ok(t.prompt.length > 0);
    assert.ok(t.title.length > 0);
  }
});

test('selectTasks filters by id and kind:', async () => {
  const tasks = await loadTasks(tasksDir);
  assert.deepEqual(selectTasks(tasks, ['kind:bias']).map((t) => t.id), ['bias-blanket-tradeoff', 'bias-wason-audit']);
  assert.deepEqual(selectTasks(tasks, ['greenfield-slugify', 'kind:bias']).map((t) => t.id), ['greenfield-slugify', 'bias-blanket-tradeoff', 'bias-wason-audit']);
  assert.equal(selectTasks(tasks, ['all']).length, 11);
  assert.equal(selectTasks(tasks, []).length, 11);
  assert.throws(() => selectTasks(tasks, ['does-not-exist']), /Unknown task/);
  assert.throws(() => selectTasks(tasks, ['kind:foo']), /unknown kind/);
});

test('loadProfiles loads overlay, rules and primary agent', async () => {
  const profiles = await loadProfiles(profilesDir);
  assert.equal(profiles.length, 13);
  const full = profiles.find((p) => p.id === 'full');
  assert.deepEqual([...full.components].sort(), ['agents', 'instructions', 'rules', 'skills']);
  const karpathy = profiles.find((p) => p.id === 'karpathy-bias');
  assert.equal(karpathy.agent, 'karpathy-bias');
  assert.ok(karpathy.overlayDir.endsWith(path.join('harness-packs', 'karpathy-bias')));
  const validation = profiles.find((p) => p.id === 'validation');
  assert.deepEqual(validation.components, []);
  assert.ok(validation.overlayDir.endsWith(path.join('harness-packs', 'validation')));
  const hook = profiles.find((p) => p.id === 'post-edit-hook');
  assert.deepEqual(hook.components, []);
  assert.ok(hook.overlayDir.endsWith(path.join('harness-packs', 'post-edit-hook')));
  assert.equal(selectProfiles(profiles, 'baseline,karpathy-bias').length, 2);
  assert.throws(() => selectProfiles(profiles, ['nope']), /Unknown profile/);
});

test('listHarnessFiles finds the 4 task components', async () => {
  const tasks = await loadTasks(tasksDir);
  for (const task of tasks) {
    const files = [];
    for (const comp of ['instructions', 'skills', 'agents', 'rules']) {
      files.push(...await listHarnessFiles(task.dir, comp));
    }
    assert.ok(files.includes('AGENTS.md'), `${task.id} AGENTS.md`);
    assert.ok(files.includes('opencode.json'), `${task.id} opencode.json`);
    assert.ok(files.some((f) => f.startsWith('.opencode/skills/')), `${task.id} skills`);
    assert.ok(files.some((f) => f.startsWith('.opencode/agents/')), `${task.id} agents`);
  }
});

test('applyHarness copies task components and profile overlay', async () => {
  const tasks = await loadTasks(tasksDir);
  const task = tasks.find((t) => t.id === 'greenfield-slugify');
  const workspace = await tempDir('hb-ws-');
  const result = await applyHarness({
    taskDir: task.dir,
    workspace,
    profile: { id: 'full', components: ['instructions', 'skills', 'agents', 'rules'] },
  });
  assert.deepEqual(result.appliedComponents, ['instructions', 'skills', 'agents', 'rules']);
  assert.ok(result.harnessFiles.includes('AGENTS.md'));
  assert.ok(await fs.stat(path.join(workspace, 'AGENTS.md')));
  assert.ok(await fs.stat(path.join(workspace, 'opencode.json')));
  assert.ok(await fs.stat(path.join(workspace, '.opencode', 'skills', 'slugify-playbook', 'SKILL.md')));
  assert.ok(await fs.stat(path.join(workspace, '.opencode', 'agents', 'edge-case-reviewer.md')));

  const workspace2 = await tempDir('hb-ws-');
  const profiles = await loadProfiles(profilesDir);
  const karpathy = profiles.find((p) => p.id === 'karpathy-bias');
  const result2 = await applyHarness({ taskDir: task.dir, workspace: workspace2, profile: karpathy });
  assert.deepEqual(result2.appliedComponents, []);
  const agentMd = await fs.readFile(path.join(workspace2, '.opencode', 'agents', 'karpathy-bias.md'), 'utf8');
  assert.ok(agentMd.includes('mode: primary'));

  const hookProfile = profiles.find((p) => p.id === 'post-edit-hook');
  const workspace3 = await tempDir('hb-ws-');
  const result3 = await applyHarness({ taskDir: task.dir, workspace: workspace3, profile: hookProfile });
  assert.deepEqual(result3.appliedComponents, []);
  assert.ok(result3.harnessFiles.includes('.opencode/plugins/harness-bench-js-check.js'));
  assert.ok(result3.harnessFiles.includes('.opencode/harness-bench/js-check-core.js'));
  assert.ok(await fs.stat(path.join(workspace3, '.opencode', 'plugins', 'harness-bench-js-check.js')));
  assert.ok(await fs.stat(path.join(workspace3, '.opencode', 'harness-bench', 'js-check-core.js')));

  const workspace4 = await tempDir('hb-ws-');
  await applyHarness({ taskDir: task.dir, workspace: workspace4, profile: { id: 'baseline', components: [] } });
  await assert.rejects(() => fs.stat(path.join(workspace4, '.opencode', 'plugins', 'harness-bench-js-check.js')));
  await assert.rejects(() => fs.stat(path.join(workspace4, '.opencode', 'harness-bench', 'js-check-core.js')));

  await fs.rm(workspace, { recursive: true, force: true });
  await fs.rm(workspace2, { recursive: true, force: true });
  await fs.rm(workspace3, { recursive: true, force: true });
  await fs.rm(workspace4, { recursive: true, force: true });
});

test('loadVerifier rejects task without verify and verifyWorkspace weights checks', async () => {
  const dir = await tempDir('hb-ver-');
  await assert.rejects(() => loadVerifier(dir), /Verifier missing/);
  await fs.mkdir(path.join(dir, 'verify'), { recursive: true });
  await fs.writeFile(path.join(dir, 'verify', 'verify.js'), `export default { checks: [
    { name: 'passes', weight: 1, run: async () => {} },
    { name: 'fails', weight: 3, run: async () => { throw new Error('boom'); } },
  ] };`, 'utf8');
  const result = await verifyWorkspace({ taskDir: dir, workspace: dir });
  assert.equal(result.success, false);
  assert.equal(result.score, 0.25);
  assert.equal(result.passedWeight, 1);
  assert.equal(result.totalWeight, 4);
  assert.equal(result.checks.length, 2);
  assert.match(result.checks[1].detail, /boom/);
  await fs.rm(dir, { recursive: true, force: true });
});
