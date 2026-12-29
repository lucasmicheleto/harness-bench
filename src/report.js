import fsp from 'node:fs/promises';
import path from 'node:path';
import { exists, readJson, writeJson, ensureDir } from './util.js';

export const METRIC_KEYS = [
  'successRate', 'score',
  'tokensTotal', 'tokensInput', 'tokensCacheRead', 'tokensCacheWrite',
  'tokensOutput', 'tokensReasoning', 'tokensPrompt', 'tokensCompletion',
  'cost', 'wallTimeMs', 'agentActiveMs', 'steps', 'toolCalls',
];

const num = (v) => (Number.isFinite(v) ? v : 0);
const round = (v, digits = 4) => (Number.isFinite(v) ? Number(v.toFixed(digits)) : null);

export async function loadRuns(resultsDir) {
  const runsDir = path.join(resultsDir, 'runs');
  let entries;
  try {
    entries = await fsp.readdir(runsDir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const runs = [];
  for (const entry of entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(runsDir, entry.name, 'run.json');
    if (!(await exists(file))) continue;
    try {
      runs.push(await readJson(file));
    } catch (err) {
      throw new Error(`invalid run.json in ${file}: ${err.message}`);
    }
  }
  return runs;
}

export function sampleFromRun(run) {
  const m = run.metrics || {};
  const t = m.tokens || {};
  const v = run.verify || {};
  return {
    successRate: run.status === 'ok' && v.success === true ? 1 : 0,
    score: Number.isFinite(v.score) ? v.score : 0,
    tokensTotal: num(t.total),
    tokensInput: num(t.input),
    tokensCacheRead: num(t.cacheRead),
    tokensCacheWrite: num(t.cacheWrite),
    tokensOutput: num(t.output),
    tokensReasoning: num(t.reasoning),
    tokensPrompt: num(t.prompt),
    tokensCompletion: num(t.completion),
    cost: num(m.cost),
    wallTimeMs: num(m.wallTimeMs ?? run.durationMs),
    agentActiveMs: num(m.activeStepMs),
    steps: num(m.steps),
    toolCalls: num(m.toolCalls),
  };
}

export function median(values) {
  const vals = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (vals.length === 0) return null;
  const mid = Math.floor(vals.length / 2);
  return vals.length % 2 === 1 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
}

function sampleStdev(values) {
  const vals = values.filter((v) => Number.isFinite(v));
  if (vals.length < 2) return null;
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  return Math.sqrt(vals.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (vals.length - 1));
}

function attachMedians(out, samples) {
  out.tokensTotalMedian = round(median(samples.map((s) => s.tokensTotal)));
  out.wallTimeMsMedian = round(median(samples.map((s) => s.wallTimeMs)));
  out.scoreMedian = round(median(samples.map((s) => s.score)));
  out.successRateStdev = round(sampleStdev(samples.map((s) => s.successRate)));
  out.scoreStdev = round(sampleStdev(samples.map((s) => s.score)));
  out.tokensTotalStdev = round(sampleStdev(samples.map((s) => s.tokensTotal)));
  out.wallTimeMsStdev = round(sampleStdev(samples.map((s) => s.wallTimeMs)));
  return out;
}

function meanMetrics(samples, extra = {}) {
  const out = { runs: samples.length, ...extra };
  for (const key of METRIC_KEYS) {
    const vals = samples.map((s) => s[key]).filter((v) => Number.isFinite(v));
    out[key] = vals.length ? round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  }
  return attachMedians(out, samples);
}

function aggregateTaskWeighted(runs) {
  const byTask = new Map();
  for (const run of runs) {
    const id = run.task?.id || 'unknown';
    if (!byTask.has(id)) byTask.set(id, []);
    byTask.get(id).push(sampleFromRun(run));
  }
  const perTask = [...byTask.values()].map((samples) => meanMetrics(samples));
  const out = { runs: runs.length, tasks: perTask.length };
  for (const key of METRIC_KEYS) {
    const vals = perTask.map((p) => p[key]).filter((v) => Number.isFinite(v));
    out[key] = vals.length ? round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  }
  return attachMedians(out, runs.map(sampleFromRun));
}

function pctDelta(current, baseline) {
  if (!Number.isFinite(current) || !Number.isFinite(baseline)) return null;
  if (baseline === 0) return current === 0 ? 0 : null;
  return round(((current - baseline) / baseline) * 100);
}

function pointsDelta(current, baseline) {
  if (!Number.isFinite(current) || !Number.isFinite(baseline)) return null;
  return round((current - baseline) * 100);
}

function computeDelta(baseRow, row) {
  if (!baseRow) {
    return { tokensTotalPct: null, tokensInputPct: null, wallTimeMsPct: null, stepsPct: null, scorePts: null, successRatePts: null };
  }
  return {
    tokensTotalPct: pctDelta(row.tokensTotal, baseRow.tokensTotal),
    tokensInputPct: pctDelta(row.tokensInput, baseRow.tokensInput),
    wallTimeMsPct: pctDelta(row.wallTimeMs, baseRow.wallTimeMs),
    stepsPct: pctDelta(row.steps, baseRow.steps),
    scorePts: pointsDelta(row.score, baseRow.score),
    successRatePts: pointsDelta(row.successRate, baseRow.successRate),
  };
}

function buildRows(runs, { taskLevel = false, baselineProfile = 'baseline' } = {}) {
  const byProfile = new Map();
  const names = new Map();
  for (const run of runs) {
    const id = run.profile?.id || 'unknown';
    if (!byProfile.has(id)) byProfile.set(id, []);
    byProfile.get(id).push(run);
    if (!names.has(id)) names.set(id, run.profile?.name || id);
  }
  const ids = [...byProfile.keys()].sort((a, b) => {
    if (a === baselineProfile) return -1;
    if (b === baselineProfile) return 1;
    return a.localeCompare(b);
  });
  const rows = ids.map((id) => {
    const list = byProfile.get(id);
    const agg = taskLevel ? meanMetrics(list.map(sampleFromRun), { tasks: 1 }) : aggregateTaskWeighted(list);
    const statusCounts = {};
    const diagnosisCounts = {};
    for (const r of list) {
      const st = r.status || 'unknown';
      statusCounts[st] = (statusCounts[st] || 0) + 1;
      const layer = r.diagnosis?.firstFailingLayer || 'none';
      diagnosisCounts[layer] = (diagnosisCounts[layer] || 0) + 1;
    }
    return {
      profileId: id,
      profileName: names.get(id),
      ...agg,
      errored: list.filter((r) => r.status && r.status !== 'ok').length,
      statusCounts,
      diagnosisCounts,
    };
  });
  const baselineRow = rows.find((r) => r.profileId === baselineProfile) || null;
  for (const row of rows) row.delta = computeDelta(baselineRow, row);
  return rows;
}

export function aggregateRuns(runs, { baselineProfile = 'baseline' } = {}) {
  const validRuns = (Array.isArray(runs) ? runs : []).filter((r) => r && typeof r === 'object');
  const models = [...new Set(validRuns.map((r) => r.model || 'unknown'))].sort();
  const summary = { generatedAt: new Date().toISOString(), baselineProfile, models: [] };
  for (const model of models) {
    const mRuns = validRuns.filter((r) => (r.model || 'unknown') === model);
    const kinds = [...new Set(mRuns.map((r) => r.task?.kind || 'unknown'))].sort();
    const byKind = {};
    for (const kind of kinds) {
      const kRuns = mRuns.filter((r) => (r.task?.kind || 'unknown') === kind);
      byKind[kind] = { rows: buildRows(kRuns, { taskLevel: false, baselineProfile }) };
    }
    const taskIds = [...new Set(mRuns.map((r) => r.task?.id || 'unknown'))].sort();
    const tasks = taskIds.map((id) => {
      const tRuns = mRuns.filter((r) => (r.task?.id || 'unknown') === id);
      const meta = tRuns[0]?.task || {};
      return {
        id,
        kind: meta.kind || 'unknown',
        title: meta.title || id,
        rows: buildRows(tRuns, { taskLevel: true, baselineProfile }),
      };
    });
    summary.models.push({
      model,
      runs: mRuns.length,
      kinds,
      overall: { rows: buildRows(mRuns, { taskLevel: false, baselineProfile }) },
      byKind,
      tasks,
    });
  }
  return summary;
}

const nfInt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function fmtPct(v) { return Number.isFinite(v) ? `${nf1.format(v * 100)}%` : '-'; }
function fmtInt(v) { return Number.isFinite(v) ? nfInt.format(v) : '-'; }
function fmtSec(ms) { return Number.isFinite(ms) ? `${nf1.format(ms / 1000)} s` : '-'; }
function fmtDeltaPct(v) { if (!Number.isFinite(v)) return '-'; const s = v > 0 ? '+' : ''; return `${s}${nf1.format(v)}%`; }
function fmtMeanStdev(mean, stdev, formatter) {
  const value = formatter(mean);
  return Number.isFinite(stdev) ? `${value} ± ${formatter(stdev)}` : `${value} (n<2)`;
}
function fmtStdev(stdev, formatter) { return Number.isFinite(stdev) ? formatter(stdev) : 'n<2'; }
function esc(s) { return String(s).replace(/\|/g, '\\|'); }

function renderSummaryTable(rows) {
  const lines = [
    '| Profile | Runs | Success (mean ± SD) | Score (mean ± SD) | Total tokens | Tokens SD | Tokens (median) | Δ Tokens | Time | Time SD | Time (median) | Δ Time | Steps |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  ];
  for (const r of rows) {
    lines.push(`| ${esc(r.profileName || r.profileId)} | ${r.runs} | ${fmtMeanStdev(r.successRate, r.successRateStdev, fmtPct)} | ${fmtMeanStdev(r.score, r.scoreStdev, fmtPct)} | ${fmtInt(r.tokensTotal)} | ${fmtStdev(r.tokensTotalStdev, fmtInt)} | ${fmtInt(r.tokensTotalMedian)} | ${fmtDeltaPct(r.delta?.tokensTotalPct)} | ${fmtSec(r.wallTimeMs)} | ${fmtStdev(r.wallTimeMsStdev, fmtSec)} | ${fmtSec(r.wallTimeMsMedian)} | ${fmtDeltaPct(r.delta?.wallTimeMsPct)} | ${fmtInt(r.steps)} |`);
  }
  return lines.join('\n');
}

function fmtCounts(obj) {
  const entries = Object.entries(obj || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return entries.length ? entries.map(([k, v]) => `${k}: ${v}`).join(', ') : '-';
}

function renderDiagnosisTable(rows) {
  const lines = [
    '| Profile | Status | First failing layer |',
    '|---|---|---|',
  ];
  for (const r of rows) {
    lines.push(`| ${esc(r.profileName || r.profileId)} | ${esc(fmtCounts(r.statusCounts))} | ${esc(fmtCounts(r.diagnosisCounts))} |`);
  }
  return lines.join('\n');
}

function renderTaskTable(tasks) {
  const lines = [
    '| Task | Kind | Profile | Success (mean ± SD) | Score (mean ± SD) | Tokens (mean ± SD) | Time (mean ± SD) | Steps |',
    '|---|---|---|---:|---:|---:|---:|---:|',
  ];
  for (const task of tasks) {
    for (const r of task.rows) {
      lines.push(`| ${esc(task.id)} | ${esc(task.kind)} | ${esc(r.profileName || r.profileId)} | ${fmtMeanStdev(r.successRate, r.successRateStdev, fmtPct)} | ${fmtMeanStdev(r.score, r.scoreStdev, fmtPct)} | ${fmtMeanStdev(r.tokensTotal, r.tokensTotalStdev, fmtInt)} | ${fmtMeanStdev(r.wallTimeMs, r.wallTimeMsStdev, fmtSec)} | ${fmtInt(r.steps)} |`);
    }
  }
  return lines.join('\n');
}

export function formatMarkdown(summary) {
  const lines = [
    '# harness-bench results',
    '',
    `Generated at: ${summary.generatedAt}`,
    `Baseline: \`${summary.baselineProfile}\``,
    '',
  ];
  if (!summary.models || summary.models.length === 0) {
    lines.push('No executions found.');
    return `${lines.join('\n')}\n`;
  }
  for (const m of summary.models) {
    lines.push(`## Model \`${m.model}\``, '', `Executions: ${m.runs}`, '');
    lines.push('### Overall summary', '', renderSummaryTable(m.overall.rows), '');
    lines.push('### Diagnosis (first failing layer)', '', renderDiagnosisTable(m.overall.rows), '');
    lines.push('### By task kind', '');
    for (const kind of m.kinds) {
      lines.push(`#### ${kind}`, '', renderSummaryTable(m.byKind[kind].rows), '');
    }
    lines.push('### By task', '', renderTaskTable(m.tasks), '');
  }
  lines.push(
    '### Legend', '',
    '- **Success**: execution ended without error (`status=ok`) and all checks passed; sample SD appears when there are at least two runs.',
    '- **Score**: weighted sum of passed checks (0-100%), regardless of exit status; SD for success/score/tokens/time is sample SD.',
    '- **Total tokens**: new input + cache read + cache write + output + reasoning, summed across all steps.',
    '- **Median**: central value across executions (less sensitive to outliers than the mean).',
    '- **Delta**: variation relative to the baseline profile (negative in tokens/time = savings).',
    '- **First failing layer**: diagnostic heuristic (`control`, `planning`, `execution`, `verification`, `memory`, or `none` when execution and verification passed).',
    '',
  );
  return lines.join('\n');
}

export async function buildReport({ resultsDir, outDir = resultsDir, baselineProfile = 'baseline' } = {}) {
  const runs = await loadRuns(resultsDir);
  const summary = aggregateRuns(runs, { baselineProfile });
  const markdown = formatMarkdown(summary);
  await ensureDir(outDir);
  await writeJson(path.join(outDir, 'summary.json'), summary);
  const mdPath = path.join(outDir, 'report.md');
  await fsp.writeFile(mdPath, markdown, 'utf8');
  return { summary, markdown, files: { summary: path.join(outDir, 'summary.json'), markdown: mdPath } };
}
