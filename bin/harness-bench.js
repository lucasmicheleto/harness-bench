#!/usr/bin/env node
import path from 'node:path';
import process from 'node:process';
import { loadConfig, COMPONENTS } from '../src/config.js';
import { loadProfiles, selectProfiles } from '../src/profiles.js';
import { loadTasks, selectTasks, listHarnessFiles } from '../src/tasks.js';
import { loadVerifier } from '../src/verify.js';
import { runTrial, resolveOpencodeCommand, getOpencodeVersion } from '../src/runner.js';
import { buildReport } from '../src/report.js';
import { loadRunsMulti, filterByTask, aggregateCombos, rankCombos, formatRecommend } from '../src/recommend.js';
import { RunProgress, readProgress, formatProgressText } from '../src/progress.js';
import { lintTask } from '../src/lint.js';
import { collectAll, buildIndex, searchItems } from '../src/harness.js';
import { scrapeRepos, loadSources } from '../src/scrape.js';
import { exists, ROOT_DIR, writeJson } from '../src/util.js';

const HELP = `harness-bench - benchmark of agent harnesses (tokens, speed and effectiveness)

Usage:
  harness-bench validate
  harness-bench list [--json]
  harness-bench run [options]
  harness-bench report [options]
  harness-bench status [options]
  harness-bench recommend [options]
  harness-bench harness [index|list|search]
  harness-bench scrape [options]

Run options:
  --task <id|kind:greenfield|kind:brownfield|kind:bias,...>  Tasks (default: all; can repeat)
  --profile <id,...|all>                           Profiles (default: all; can repeat)
  --model <provider/model,...>                     Models (default: harness-bench.config.json)
  --reps <n>                                       Repetitions per combination (default: config)
  --timeout <ms>                                   Timeout per execution (default: config)
  --max-steps <n>                                  Step limit (0 = no limit; default: config)
  --max-tool-calls <n>                             Tool call limit (0 = no limit; default: config)
  --heartbeat <sec>                                Console progress heartbeat interval (default: 15)
  --out <dir>                                      Results directory (default: .harness-bench/results)
  --baseline <profileId>                           Baseline profile for deltas (default: config)
  --keep-workspace                                 Copy the final workspace to runs/<runId>/workspace
  --dry-run                                        Only list the matrix jobs

Report options:
  --out <dir>        Results directory
  --baseline <id>    Baseline profile
  --json             Print the summary as JSON instead of Markdown

Status options:
  --out <dir>        Results directory (default: config)
  --json             Print raw progress.json as JSON

Recommend options:
  --out <dir,...>      Results folders (comma-separated; default: config)
  --task <id|kind,...> Filter by task (default: all)
  --goal <tokens|time> Efficiency axis for tie-breaking (default: tokens)
  --json               Print raw ranking JSON

Harness options:
  index                 Generate a categorized index at --out (default: .harness-bench/corpus/index.json)
  list [--category <id>] [--kind <type>] [--json]
  search <term> [--category <id>] [--kind <type>] [--json]
  --category <id>    Filter by category
  --kind <type>      instructions|skills|agents|rules
  --scope <local|corpus|all>  Item source (default: all)

Scrape options:
  --repo <owner/name,...>  Specific repos (default: catalog configs/harness-sources.json)
  --layer <content|index|mcp>  Filter the catalog by layer
  --limit <n>            Max files per repo (default: 20)
  --out <dir>            Corpus destination (default: .harness-bench/corpus)
  --token <token>        Optional GitHub token (or GITHUB_TOKEN env var)
  --json                 Print JSON summary

Environment variables:
  HARNESS_BENCH_OPENCODE  Path to the opencode binary (or a fake .js script for tests)
  HARNESS_BENCH_ROOT      Alternative root directory (for tests)
  HARNESS_BENCH_MODEL     Default model when --model is not passed
  HARNESS_BENCH_OPENCODE_CONFIG  JSON copied as isolated global OpenCode config (e.g. local providers)
`;

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') { positional.push(...argv.slice(i + 1)); break; }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      let key;
      let value;
      if (eq !== -1) {
        key = arg.slice(2, eq);
        value = arg.slice(eq + 1);
      } else {
        key = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) { value = next; i++; } else { value = true; }
      }
      if (key === 'model' || key === 'task' || key === 'profile') {
        flags[key] = flags[key] || [];
        flags[key].push(value);
      } else {
        flags[key] = value;
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function splitValues(flagValue) {
  if (flagValue === undefined || flagValue === true) return [];
  const arr = Array.isArray(flagValue) ? flagValue : [flagValue];
  return arr.flatMap((v) => String(v).split(',')).map((s) => s.trim()).filter(Boolean);
}

function positiveInt(value, name) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`--${name} must be a positive integer.`);
  return n;
}

function nonNegativeInt(value, name) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} must be an integer >= 0.`);
  return n;
}

async function cmdValidate({ config }) {
  const errors = [];
  const warnings = [];
  let profiles = [];
  let tasks = [];
  try { profiles = await loadProfiles(config.profilesDir); } catch (err) { errors.push(err.message); }
  try { tasks = await loadTasks(config.tasksDir); } catch (err) { errors.push(err.message); }
  if (profiles.length === 0) errors.push(`No profiles found in ${config.profilesDir}`);
  if (!profiles.some((p) => p.id === config.baselineProfile)) errors.push(`Baseline profile "${config.baselineProfile}" not found.`);
  if (tasks.length === 0) warnings.push(`No tasks found in ${config.tasksDir}`);
  for (const task of tasks) {
    if (!(await exists(task.workspaceDir))) errors.push(`Task ${task.id}: missing workspace (${task.workspaceDir})`);
    for (const comp of COMPONENTS) {
      const files = await listHarnessFiles(task.dir, comp);
      if (files.length === 0) warnings.push(`Task ${task.id}: component "${comp}" has no artifacts (ignored in this profile).`);
    }
    try {
      const checks = await loadVerifier(task.dir);
      if (checks.length === 0) errors.push(`Task ${task.id}: verifier has no checks.`);
    } catch (err) {
      errors.push(`Task ${task.id}: ${err.message}`);
    }
    const lint = await lintTask(task.dir);
    for (const err of lint.errors) errors.push(`Task ${task.id}: ${err}`);
    for (const warn of lint.warnings) warnings.push(`Task ${task.id}: ${warn}`);
  }
  for (const w of warnings) console.log(`WARNING: ${w}`);
  for (const e of errors) console.error(`ERROR: ${e}`);
  if (errors.length > 0) return 1;
  const byKind = {};
  for (const t of tasks) byKind[t.kind] = (byKind[t.kind] || 0) + 1;
  const kinds = Object.entries(byKind).map(([k, v]) => `${k}: ${v}`).join(', ') || 'none';
  console.log(`OK: ${profiles.length} profiles, ${tasks.length} tasks (${kinds}), baseline="${config.baselineProfile}".`);
  return 0;
}

async function cmdList({ config, flags }) {
  const profiles = await loadProfiles(config.profilesDir);
  const tasks = await loadTasks(config.tasksDir);
  const taskInfo = [];
  for (const t of tasks) {
    const comps = {};
    for (const c of COMPONENTS) comps[c] = (await listHarnessFiles(t.dir, c)).length > 0;
    taskInfo.push({ id: t.id, kind: t.kind, title: t.title, components: comps });
  }
  if (flags.json) {
    console.log(JSON.stringify({
      profiles: profiles.map((p) => ({ id: p.id, name: p.name, description: p.description, components: p.components })),
      tasks: taskInfo,
    }, null, 2));
    return 0;
  }
  console.log('Profiles:');
  for (const p of profiles) console.log(`  ${p.id.padEnd(14)} [${p.components.join(', ') || 'none'}] ${p.description}`);
  console.log('\nTasks:');
  for (const t of taskInfo) {
    const comps = Object.entries(t.components).filter(([, v]) => v).map(([k]) => k).join(', ') || 'none';
    console.log(`  ${t.id.padEnd(26)} [${t.kind}] ${t.title}`);
    console.log(`  ${' '.repeat(26)} components: ${comps}`);
  }
  return 0;
}

async function cmdRun({ config, flags }) {
  const profiles = await loadProfiles(config.profilesDir);
  const tasks = await loadTasks(config.tasksDir);
  const selectedProfiles = selectProfiles(profiles, flags.profile ? splitValues(flags.profile) : undefined);
  const selectedTasks = selectTasks(tasks, flags.task ? splitValues(flags.task) : undefined);
  const envModel = process.env.HARNESS_BENCH_MODEL ? [process.env.HARNESS_BENCH_MODEL] : [];
  const models = flags.model ? splitValues(flags.model) : (envModel.length ? envModel : config.models);
  if (models.length === 0) throw new Error('No model defined (use --model or harness-bench.config.json).');
  const reps = flags.reps !== undefined ? positiveInt(flags.reps, 'reps') : config.reps;
  const timeoutMs = flags.timeout !== undefined ? positiveInt(flags.timeout, 'timeout') : config.timeoutMs;
  const maxSteps = flags['max-steps'] !== undefined ? nonNegativeInt(flags['max-steps'], 'max-steps') : config.maxSteps;
  const maxToolCalls = flags['max-tool-calls'] !== undefined ? nonNegativeInt(flags['max-tool-calls'], 'max-tool-calls') : config.maxToolCalls;
  const baselineProfile = typeof flags.baseline === 'string' ? flags.baseline : config.baselineProfile;
  const resultsDir = typeof flags.out === 'string' ? path.resolve(process.cwd(), flags.out) : config.resultsDir;
  if (!profiles.some((p) => p.id === baselineProfile)) throw new Error(`Baseline profile "${baselineProfile}" not found.`);
  if (!selectedProfiles.some((p) => p.id === baselineProfile)) console.warn(`WARNING: baseline "${baselineProfile}" is outside the selection; deltas will be empty.`);
  const keepWorkspace = Boolean(flags['keep-workspace']);
  const dryRun = Boolean(flags['dry-run']);

  const orderedProfiles = [...selectedProfiles].sort((a, b) => {
    if (a.id === baselineProfile) return -1;
    if (b.id === baselineProfile) return 1;
    return 0;
  });
  const jobs = [];
  for (const model of models) {
    for (const task of selectedTasks) {
      for (const profile of orderedProfiles) {
        for (let repetition = 1; repetition <= reps; repetition++) jobs.push({ model, task, profile, repetition });
      }
    }
  }
  if (jobs.length === 0) throw new Error('No jobs to run (check --task/--profile).');
  console.log(`Matrix: ${selectedTasks.length} tasks x ${selectedProfiles.length} profiles x ${models.length} models x ${reps} repetitions = ${jobs.length} executions.`);
  if (dryRun) {
    for (const job of jobs) console.log(`- [dry-run] ${job.model} | ${job.task.id} (${job.task.kind}) | ${job.profile.id} | r${job.repetition}`);
    return 0;
  }

  const resolved = resolveOpencodeCommand(process.env);
  const version = getOpencodeVersion(resolved, process.env);
  console.log(`OpenCode: ${resolved.display}${version ? ` (${version})` : ''} | results in ${resultsDir}`);
  const heartbeatMs = flags.heartbeat !== undefined ? positiveInt(flags.heartbeat, 'heartbeat') * 1000 : 15000;
  console.log(`Heartbeat every ${heartbeatMs / 1000}s.`);
  let ok = 0;
  let failed = 0;
  const started = Date.now();
  const progress = new RunProgress({ resultsDir, total: jobs.length });
  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    const jobMeta = { index: i + 1, model: job.model, task: job.task.id, profile: job.profile.id, repetition: job.repetition };
    process.stdout.write(`[${i + 1}/${jobs.length}] ${job.task.id} | ${job.profile.id} | r${job.repetition} | ${job.model} ... `);
    const jobStarted = Date.now();
    await progress.start(jobMeta);
    const heart = setInterval(() => {
      const snap = progress.snapshot();
      const c = snap.current;
      if (!c) return;
      const elapsed = Math.round((Date.now() - c.startedMs) / 1000);
      const last = c.lastEventAt ? Math.round((Date.now() - Date.parse(c.lastEventAt)) / 1000) : null;
      process.stdout.write(`\n    [${snap.done + 1}/${snap.total}] ${c.task} | ${c.profile} | ${c.model} | ~${elapsed}s ago | steps=${c.steps} | tools=${c.toolCalls}${last != null ? ` | last event ${last}s ago` : ''}\n`);
    }, heartbeatMs);
    const stopHeart = () => { clearInterval(heart); };
    try {
      const record = await runTrial({
        task: job.task, profile: job.profile, model: job.model, repetition: job.repetition,
        resultsDir, timeoutMs, maxSteps, maxToolCalls, keepWorkspace, opencodeVersion: version,
        onActivity: (info) => progress.beat(info),
      });
      stopHeart();
      const secs = ((Date.now() - jobStarted) / 1000).toFixed(1);
      const score = record.verify && record.verify.score != null ? `${(record.verify.score * 100).toFixed(1)}%` : '-';
      const total = record.metrics && record.metrics.totalTokens != null ? record.metrics.totalTokens : 0;
      const layer = record.diagnosis && record.diagnosis.firstFailingLayer ? ` | layer=${record.diagnosis.firstFailingLayer}` : '';
      console.log(`${record.status} | score=${score} | tokens=${total} | ${secs}s${layer} | ${record.runId}`);
      if (record.status === 'ok') ok++;
      else failed++;
      await progress.finish(jobMeta, {
        runId: record.runId, status: record.status, durationMs: Date.now() - jobStarted,
        score: record.verify?.score, totalTokens: record.metrics?.totalTokens, error: record.error,
      });
    } catch (err) {
      stopHeart();
      failed++;
      console.log(`ERROR | ${err.message}`);
      if (process.env.HARNESS_BENCH_DEBUG) console.error(err.stack || err.message);
      await progress.finish(jobMeta, { status: 'error', durationMs: Date.now() - jobStarted, error: err.message });
    }
  }
  const report = await buildReport({ resultsDir, baselineProfile });
  console.log(`\nCompleted: ${ok} ok, ${failed} failed, in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
  console.log(`Report: ${report.files.markdown}`);
  console.log(`JSON summary: ${report.files.summary}`);
  return failed > 0 ? 2 : 0;
}

async function cmdReport({ config, flags }) {
  const resultsDir = typeof flags.out === 'string' ? path.resolve(process.cwd(), flags.out) : config.resultsDir;
  const baselineProfile = typeof flags.baseline === 'string' ? flags.baseline : config.baselineProfile;
  const report = await buildReport({ resultsDir, baselineProfile });
  if (flags.json) {
    console.log(JSON.stringify(report.summary, null, 2));
    return 0;
  }
  process.stdout.write(report.markdown);
  console.error(`\nFiles: ${report.files.markdown} | ${report.files.summary}`);
  return 0;
}

async function cmdStatus({ config, flags }) {
  const resultsDir = typeof flags.out === 'string' ? path.resolve(process.cwd(), flags.out) : config.resultsDir;
  const snapshot = await readProgress(resultsDir);
  if (flags.json) {
    console.log(JSON.stringify(snapshot, null, 2));
    return snapshot ? 0 : 1;
  }
  console.log(formatProgressText(snapshot));
  return snapshot ? 0 : 1;
}

async function cmdRecommend({ config, flags }) {
  const resultsDirs = typeof flags.out === 'string'
    ? splitValues(flags.out).map((dir) => path.resolve(process.cwd(), dir))
    : [config.resultsDir];
  const runs = await loadRunsMulti(resultsDirs);
  const filtered = filterByTask(runs, flags.task ?? null);
  const combos = aggregateCombos(filtered);
  const goal = typeof flags.goal === 'string' ? flags.goal : 'tokens';
  const ranked = rankCombos(combos, { goal });
  if (flags.json) {
    console.log(JSON.stringify(ranked, null, 2));
    return 0;
  }
  console.log(formatRecommend(ranked, { taskFilter: flags.task }));
  return 0;
}

async function cmdHarness({ config, flags, positional = [] }) {
  const sub = positional[1];
  const scope = typeof flags.scope === 'string' ? flags.scope : 'all';
  if (!['local', 'corpus', 'all'].includes(scope)) throw new Error(`invalid --scope: ${scope}. Use local|corpus|all.`);
  const items = await collectAll({ scope });
  const category = typeof flags.category === 'string' ? flags.category : null;
  const kind = typeof flags.kind === 'string' ? flags.kind : null;
  if (sub === 'index') {
    const index = buildIndex(items);
    const outRel = typeof flags.out === 'string' ? flags.out : '.harness-bench/corpus/index.json';
    const outPath = path.resolve(process.cwd(), outRel);
    await writeJson(outPath, index);
    console.log(`Index: ${index.count} items in ${Object.keys(index.categories).length} categories`);
    return 0;
  }
  if (sub === 'list') {
    const rows = searchItems(items, null, { category, kind });
    if (flags.json) {
      console.log(JSON.stringify(rows, null, 2));
      return 0;
    }
    console.log('id | kind | category | name | source');
    for (const row of rows) console.log(`${row.id} | ${row.kind} | ${row.category} | ${row.name} | ${row.source}`);
    return 0;
  }
  if (sub === 'search') {
    const query = positional[2];
    if (typeof query !== 'string' || !query.trim()) throw new Error('Usage: harness-bench harness search <term> [--category <id>] [--kind <type>] [--json]');
    const rows = searchItems(items, query, { category, kind });
    if (flags.json) {
      console.log(JSON.stringify(rows, null, 2));
      return 0;
    }
    console.log('score | id | kind | category | name | source');
    for (const row of rows) console.log(`${row.score} | ${row.id} | ${row.kind} | ${row.category} | ${row.name} | ${row.source}`);
    return 0;
  }
  console.log('Harness options:');
  console.log('  harness-bench harness index [--out <file>]   Generate categorized index (default: .harness-bench/corpus/index.json)');
  console.log('  harness-bench harness list [--category <id>] [--kind <type>] [--json]');
  console.log('  harness-bench harness search <term> [--category <id>] [--kind <type>] [--json]');
  console.log('  --category <id>    Filter by category');
  console.log('  --kind <type>      instructions|skills|agents|rules');
  console.log('  --scope <local|corpus|all>  Item source (default: all)');
  return 0;
}

async function cmdScrape({ config, flags }) {
  let repos = flags.repo ? splitValues(flags.repo) : null;
  if (repos === null && flags.layer) {
    const sources = await loadSources({ layer: flags.layer });
    repos = sources.map((s) => s.repo);
  }
  const limit = flags.limit !== undefined ? positiveInt(flags.limit, 'limit') : 20;
  const outDir = path.resolve(process.cwd(), typeof flags.out === 'string' ? flags.out : '.harness-bench/corpus');
  const token = (typeof flags.token === 'string' ? flags.token : process.env.GITHUB_TOKEN) || null;
  const summary = await scrapeRepos({ repos, limit, outDir, token });
  if (flags.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    for (const r of summary.repos) {
      if (r.ok) console.log(`OK  ${r.repo} | ${r.files} files | license=${r.license || '-'}`);
      else console.log(`ERROR ${r.repo} | ${r.error || 'failure'}`);
    }
    console.log(`Total: ${summary.totalFiles} files in ${summary.repos.filter((r) => r.ok).length} repos.`);
    if (summary.errors.length > 0) console.error(`Errors: ${summary.errors.length}`);
  }
  return summary.errors.length === 0 ? 0 : 1;
}

async function main(argv) {
  const { positional, flags } = parseArgs(argv);
  const command = positional[0];
  if (!command || command === 'help' || flags.help || positional.includes('-h')) {
    console.log(HELP);
    return 0;
  }
  const rootDir = process.env.HARNESS_BENCH_ROOT ? path.resolve(process.env.HARNESS_BENCH_ROOT) : ROOT_DIR;
  const config = await loadConfig(rootDir);
  const ctx = { config, flags, positional };
  switch (command) {
    case 'validate': return cmdValidate(ctx);
    case 'list': return cmdList(ctx);
    case 'run': return cmdRun(ctx);
    case 'report': return cmdReport(ctx);
    case 'status': return cmdStatus(ctx);
    case 'recommend': return cmdRecommend(ctx);
    case 'harness': return cmdHarness(ctx);
    case 'scrape': return cmdScrape(ctx);
    default: throw new Error(`Unknown command: ${command}. Use "harness-bench help".`);
  }
}

main(process.argv.slice(2))
  .then((code) => { process.exitCode = code; })
  .catch((err) => {
    console.error(`ERROR: ${err.message}`);
    if (process.env.HARNESS_BENCH_DEBUG) console.error(err.stack);
    process.exitCode = 1;
  });
