import fsp from 'node:fs/promises';
import path from 'node:path';
import { exists, readJson, copyDir, ensureDir, listFilesRecursive } from './util.js';
import { COMPONENTS } from './config.js';

export const TASK_KINDS = ['greenfield', 'brownfield', 'bias'];
const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export async function loadTask(taskDir) {
  const metaPath = path.join(taskDir, 'task.json');
  if (!(await exists(metaPath))) throw new Error(`task.json missing in ${taskDir}`);
  let raw;
  try { raw = await readJson(metaPath); } catch (err) { throw new Error(`invalid task.json in ${taskDir}: ${err.message}`); }
  const id = raw.id || path.basename(taskDir);
  if (typeof id !== 'string' || !ID_RE.test(id)) throw new Error(`invalid task id: ${id}`);
  if (typeof raw.title !== 'string' || !raw.title.trim()) throw new Error(`Task ${id}: "title" field is required.`);
  if (!TASK_KINDS.includes(raw.kind)) throw new Error(`Task ${id}: kind must be ${TASK_KINDS.join(' or ')} (received: ${raw.kind})`);
  const promptFile = raw.promptFile || 'PROMPT.md';
  const promptPath = path.join(taskDir, promptFile);
  if (!(await exists(promptPath))) throw new Error(`Task ${id}: missing prompt (${promptFile})`);
  const prompt = (await fsp.readFile(promptPath, 'utf8')).trim();
  if (!prompt) throw new Error(`Task ${id}: empty prompt`);
  let timeoutMs;
  if (raw.timeoutMs !== undefined) {
    if (!Number.isFinite(raw.timeoutMs) || raw.timeoutMs <= 0) throw new Error(`Task ${id}: invalid timeoutMs.`);
    timeoutMs = raw.timeoutMs;
  }
  return {
    id, title: raw.title.trim(), kind: raw.kind, prompt, promptFile, timeoutMs,
    dir: taskDir,
    workspaceDir: path.join(taskDir, 'workspace'),
    harnessDir: path.join(taskDir, 'harness'),
    verifyFile: path.join(taskDir, 'verify', 'verify.js'),
    raw,
  };
}

export async function loadTasks(tasksDir) {
  let entries;
  try { entries = await fsp.readdir(tasksDir, { withFileTypes: true }); } catch (err) { if (err.code === 'ENOENT') return []; throw err; }
  const tasks = [];
  const seen = new Set();
  for (const entry of entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const dir = path.join(tasksDir, entry.name);
    if (!(await exists(path.join(dir, 'task.json')))) continue;
    const task = await loadTask(dir);
    if (seen.has(task.id)) throw new Error(`Duplicate task: ${task.id}`);
    seen.add(task.id);
    tasks.push(task);
  }
  return tasks;
}

export function selectTasks(tasks, selectors) {
  if (!selectors || selectors === 'all' || (Array.isArray(selectors) && selectors.length === 0)) return tasks;
  const list = Array.isArray(selectors) ? selectors : String(selectors).split(',').map((s) => s.trim()).filter(Boolean);
  if (list.includes('all')) return tasks;
  const available = tasks.map((t) => t.id).join(', ');
  const selected = [];
  for (const sel of list) {
    if (typeof sel === 'string' && sel.startsWith('kind:')) {
      const kind = sel.slice(5);
      if (!TASK_KINDS.includes(kind)) throw new Error(`unknown kind: ${kind}. Use ${TASK_KINDS.join(' or ')}.`);
      const matches = tasks.filter((t) => t.kind === kind);
      for (const t of matches) if (!selected.includes(t)) selected.push(t);
      continue;
    }
    const task = tasks.find((t) => t.id === sel);
    if (!task) throw new Error(`Unknown task: ${sel}. Available: ${available}`);
    if (!selected.includes(task)) selected.push(task);
  }
  return selected;
}

export async function listHarnessFiles(taskDir, component) {
  if (!COMPONENTS.includes(component)) throw new Error(`Unknown component: ${component}`);
  if (component === 'instructions') {
    const f = path.join(taskDir, 'harness', 'instructions', 'AGENTS.md');
    return (await exists(f)) ? ['AGENTS.md'] : [];
  }
  if (component === 'rules') {
    const f = path.join(taskDir, 'harness', 'rules', 'opencode.json');
    return (await exists(f)) ? ['opencode.json'] : [];
  }
  const dir = path.join(taskDir, 'harness', component);
  const files = await listFilesRecursive(dir);
  const prefix = component === 'skills' ? '.opencode/skills/' : '.opencode/agents/';
  return files.map((f) => prefix + f);
}

export async function applyHarness({ taskDir, profile, workspace }) {
  const wanted = profile?.components || [];
  for (const comp of wanted) if (!COMPONENTS.includes(comp)) throw new Error(`Unknown component in profile: ${comp}`);
  const appliedComponents = [];
  const skippedComponents = [];
  const harnessFiles = [];
  for (const comp of COMPONENTS) {
    if (!wanted.includes(comp)) continue;
    const files = await listHarnessFiles(taskDir, comp);
    if (files.length === 0) { skippedComponents.push(comp); continue; }
    if (comp === 'instructions') {
      await ensureDir(workspace);
      await fsp.copyFile(path.join(taskDir, 'harness', 'instructions', 'AGENTS.md'), path.join(workspace, 'AGENTS.md'));
    } else if (comp === 'rules') {
      await ensureDir(workspace);
      await fsp.copyFile(path.join(taskDir, 'harness', 'rules', 'opencode.json'), path.join(workspace, 'opencode.json'));
    } else {
      const sub = comp === 'skills' ? 'skills' : 'agents';
      await copyDir(path.join(taskDir, 'harness', comp), path.join(workspace, '.opencode', sub));
    }
    appliedComponents.push(comp);
    harnessFiles.push(...files);
  }
  if (profile?.overlayDir) {
    const overlayFiles = await listFilesRecursive(profile.overlayDir);
    for (const rel of overlayFiles) {
      const dest = path.join(workspace, rel);
      await ensureDir(path.dirname(dest));
      await fsp.copyFile(path.join(profile.overlayDir, rel), dest);
      harnessFiles.push(rel);
    }
  }
  return { appliedComponents, skippedComponents, harnessFiles: [...new Set(harnessFiles)] };
}