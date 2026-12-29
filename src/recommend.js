import { loadRuns, sampleFromRun, median } from './report.js';

export async function loadRunsMulti(resultsDirs) {
  const dirs = Array.isArray(resultsDirs) ? resultsDirs : [resultsDirs];
  const all = [];
  for (const dir of dirs) {
    const runs = await loadRuns(dir);
    if (Array.isArray(runs)) all.push(...runs);
  }
  return all;
}

function filterTerms(filter) {
  if (filter === null || filter === undefined || filter === true) return [];
  const raw = Array.isArray(filter) ? filter : [filter];
  return raw
    .flatMap((v) => String(v).split(','))
    .map((s) => s.trim())
    .filter(Boolean);
}

export function filterByTask(runs, filter) {
  const list = Array.isArray(runs) ? runs : [];
  const terms = filterTerms(filter);
  if (terms.length === 0) return list.slice();
  return list.filter((run) => terms.some((term) => {
    if (term.startsWith('kind:')) return run?.task?.kind === term.slice('kind:'.length);
    return run?.task?.id === term;
  }));
}

function meanOf(values) {
  const vals = values.filter((v) => Number.isFinite(v));
  if (vals.length === 0) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function aggregateCombos(runs) {
  const groups = new Map();
  for (const run of Array.isArray(runs) ? runs : []) {
    if (!run || typeof run !== 'object') continue;
    const model = run.model || 'unknown';
    const profile = run.profile?.id || 'unknown';
    const key = `${model}\u0000${profile}`;
    if (!groups.has(key)) groups.set(key, { model, profile, samples: [] });
    groups.get(key).samples.push(sampleFromRun(run));
  }
  const combos = [];
  for (const { model, profile, samples } of groups.values()) {
    combos.push({
      model,
      profile,
      n: samples.length,
      scoreMean: meanOf(samples.map((s) => s.score)),
      scoreMedian: median(samples.map((s) => s.score)),
      successMean: meanOf(samples.map((s) => s.successRate)),
      tokensMedian: median(samples.map((s) => s.tokensTotal)),
      timeMedian: median(samples.map((s) => s.wallTimeMs)),
    });
  }
  return combos;
}

function efficiencyValue(combo, goal) {
  const value = goal === 'time' ? combo.timeMedian : combo.tokensMedian;
  return Number.isFinite(value) ? value : Infinity;
}

function compareByScoreThenEfficiency(a, b, goal) {
  const sa = Number.isFinite(a.scoreMean) ? a.scoreMean : -Infinity;
  const sb = Number.isFinite(b.scoreMean) ? b.scoreMean : -Infinity;
  if (sa < sb) return 1;
  if (sa > sb) return -1;
  const ea = efficiencyValue(a, goal);
  const eb = efficiencyValue(b, goal);
  if (ea < eb) return -1;
  if (ea > eb) return 1;
  return 0;
}

export function rankCombos(combos, { goal = 'tokens' } = {}) {
  return (Array.isArray(combos) ? combos.slice() : [])
    .sort((a, b) => compareByScoreThenEfficiency(a, b, goal));
}

function fmtPct(v) {
  return Number.isFinite(v) ? `${Math.round(v * 100)}%` : '-';
}

function fmtInt(v) {
  return Number.isFinite(v) ? String(Math.round(v)) : '-';
}

function fmtSec(ms) {
  return Number.isFinite(ms) ? `${(ms / 1000).toFixed(1)}s` : '-';
}

function fmtTokK(tokens) {
  return Number.isFinite(tokens) ? `${Math.round(tokens / 1000)}Tk` : '-';
}

function esc(s) {
  return String(s).replace(/\|/g, '\\|');
}

function taskFilterText(taskFilter) {
  if (taskFilter === null || taskFilter === undefined || taskFilter === true) return 'all';
  const text = Array.isArray(taskFilter) ? taskFilter.join(',') : String(taskFilter);
  return text.trim() ? text : 'all';
}

export function formatRecommend(ranked, { taskFilter = null } = {}) {
  const list = Array.isArray(ranked) ? ranked : [];
  const lines = [
    '# Model x harness recommendation',
    '',
    `Task: ${taskFilterText(taskFilter)}`,
    '',
    '### Ranking (score first, then the efficiency axis)',
    '',
    '| # | Model | Harness | Runs | Score | Tokens (median) | Time (median) |',
    '|---:|---|---|---:|---:|---:|---:|',
  ];
  list.forEach((combo, index) => {
    lines.push(`| ${index + 1} | \`${esc(combo.model)}\` | \`${esc(combo.profile)}\` | ${combo.n} | ${fmtPct(combo.scoreMean)} | ${fmtInt(combo.tokensMedian)} | ${fmtSec(combo.timeMedian)} |`);
  });
  lines.push('', '### Best harness per model', '');
  const bestByModel = new Map();
  for (const combo of list) {
    if (!bestByModel.has(combo.model)) bestByModel.set(combo.model, combo);
  }
  const models = [...bestByModel.keys()].sort((a, b) => a.localeCompare(b));
  if (models.length === 0) {
    lines.push('- No executions found.');
  } else {
    for (const model of models) {
      const best = bestByModel.get(model);
      lines.push(`- \`${model}\`: best \`${best.profile}\` (score ${fmtPct(best.scoreMean)}, ~${fmtTokK(best.tokensMedian)} tokens)`);
    }
  }
  lines.push('');
  return lines.join('\n');
}
