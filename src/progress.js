import fsp from 'node:fs/promises';
import path from 'node:path';

// Progress state of a `run` round, persisted to <resultsDir>/progress.json.
// Writer (run) and reader (status) are independent: the file is updated atomically.

export const PROGRESS_FILE = 'progress.json';

function round2(n) { return Math.round(n * 100) / 100; }

export class RunProgress {
  constructor({ resultsDir, total, startedJob = 0, now = Date.now } = {}) {
    this.resultsDir = resultsDir;
    this.total = total;
    this.now = now;
    this.file = path.join(resultsDir, PROGRESS_FILE);
    this.startedAt = new Date(now()).toISOString();
    this.done = startedJob;
    this.counts = {};
    this.current = null;
    this.results = [];
    this.durations = [];
    this._lastBeatMs = 0;
  }

  snapshot() {
    const avgJobMs = this.durations.length ? this.durations.reduce((a, b) => a + b, 0) / this.durations.length : null;
    const remainingMs = avgJobMs != null ? avgJobMs * (this.total - this.done) : null;
    return {
      schemaVersion: 1,
      updatedAt: new Date(this.now()).toISOString(),
      startedAt: this.startedAt,
      total: this.total,
      done: this.done,
      counts: this.counts,
      eta: avgJobMs == null ? null : { avgJobMs: Math.round(avgJobMs), remainingMs: Math.round(remainingMs) },
      current: this.current,
      results: this.results,
    };
  }

  async #flush() {
    const tmp = `${this.file}.tmp`;
    await fsp.mkdir(this.resultsDir, { recursive: true });
    await fsp.writeFile(tmp, JSON.stringify(this.snapshot(), null, 2), 'utf8');
    try {
      await fsp.rename(tmp, this.file);
    } catch (err) {
      // Windows does not overwrite an existing file via rename without a prior rm.
      if (err && (err.code === 'EEXIST' || err.code === 'EPERM')) {
        await fsp.rm(this.file, { force: true });
        await fsp.rename(tmp, this.file);
      } else {
        throw err;
      }
    }
  }

  async start(job) {
    this.current = {
      index: job.index,
      model: job.model,
      task: job.task,
      profile: job.profile,
      repetition: job.repetition,
      startedAt: new Date(this.now()).toISOString(),
      startedMs: this.now(),
      steps: 0,
      toolCalls: 0,
      lastEventAt: null,
      events: 0,
    };
    this._lastBeatMs = this.now();
    await this.#flush();
  }

  // Updated by the runner on every relevant event; written at most every `throttleMs`.
  async beat(info, throttleMs = 2000) {
    if (!this.current) return;
    this.current.steps = info.steps ?? this.current.steps;
    this.current.toolCalls = info.toolCalls ?? this.current.toolCalls;
    this.current.events = info.events ?? this.current.events;
    if (info.lastEventAtMs) this.current.lastEventAt = new Date(info.lastEventAtMs).toISOString();
    const t = this.now();
    if (t - this._lastBeatMs < throttleMs) return;
    this._lastBeatMs = t;
    await this.#flush();
  }

  async finish(job, record) {
    const durationMs = record.durationMs ?? (this.now() - (this.current?.startedMs ?? this.now()));
    this.done += 1;
    this.counts[record.status] = (this.counts[record.status] || 0) + 1;
    this.durations.push(durationMs);
    this.results.push({
      index: job.index,
      runId: record.runId ?? null,
      model: job.model,
      task: job.task,
      profile: job.profile,
      repetition: job.repetition,
      status: record.status,
      score: record.score != null ? round2(record.score) : null,
      totalTokens: record.totalTokens ?? null,
      durationMs: Math.round(durationMs),
      error: record.error ? String(record.error).slice(0, 200) : null,
    });
    this.current = null;
    await this.#flush();
  }
}

export async function readProgress(resultsDir) {
  try {
    const raw = await fsp.readFile(path.join(resultsDir, PROGRESS_FILE), 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function formatProgressText(snapshot, { now = Date.now } = {}) {
  if (!snapshot) return 'No progress.json in this results folder (round not started or predates the feature).';
  const ageSec = snapshot.current?.lastEventAt
    ? Math.max(0, Math.round((now() - Date.parse(snapshot.current.lastEventAt)) / 1000))
    : null;
  const lines = [];
  lines.push(`Progress: ${snapshot.done}/${snapshot.total} jobs completed`);
  const counts = Object.entries(snapshot.counts || {}).map(([k, v]) => `${k}=${v}`).join(' ') || 'none';
  lines.push(`Status: ${counts}`);
  if (snapshot.eta) lines.push(`ETA: ~${Math.round(snapshot.eta.remainingMs / 1000)}s remaining (avg ${Math.round(snapshot.eta.avgJobMs / 1000)}s/job)`);
  if (snapshot.current) {
    const c = snapshot.current;
    const elapsed = Math.round((now() - Date.parse(c.startedAt)) / 1000);
    lines.push(`Current [${c.index}/${snapshot.total}]: ${c.model} | ${c.task} | ${c.profile} | r${c.repetition}`);
    lines.push(`  ${elapsed}s ago | steps=${c.steps} | tools=${c.toolCalls} | events=${c.events}${ageSec != null ? ` | last event ${ageSec}s ago` : ''}`);
  } else {
    lines.push('Current: no job running');
  }
  const recent = (snapshot.results || []).slice(-5);
  if (recent.length) {
    lines.push('Recent:');
    for (const r of recent) {
      const score = r.score != null ? `${(r.score * 100).toFixed(0)}%` : '-';
      lines.push(`  ${r.status.padEnd(14)} ${r.task} | ${r.profile} | r${r.repetition} | score=${score} | ${Math.round(r.durationMs / 1000)}s`);
    }
  }
  return lines.join('\n');
}
