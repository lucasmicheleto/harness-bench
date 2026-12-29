function num(v) { return Number.isFinite(v) ? v : 0; }

export function parseEventStream(text) {
  const events = [];
  let parseErrors = 0;
  if (typeof text !== 'string') return { events, parseErrors };
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    try { events.push(JSON.parse(line)); } catch { parseErrors++; }
  }
  return { events, parseErrors };
}

export function summarizeEvents(events, { startTimeMs = null, endTimeMs = null, parseErrors = 0 } = {}) {
  const tokens = { input: 0, output: 0, reasoning: 0, cacheRead: 0, cacheWrite: 0 };
  const tools = {};
  let steps = 0, toolCalls = 0, cost = 0, sessionId = null;
  let firstEventTs = null, firstStepStartTs = null, firstTextTs = null;
  let activeStepMs = 0;
  const stepDurationsMs = [];
  const openStarts = new Map();
  const hasStart = Number.isFinite(startTimeMs);
  for (const ev of events) {
    if (!ev || typeof ev !== 'object') continue;
    const ts = Number.isFinite(ev.timestamp) ? ev.timestamp : null;
    if (ts !== null && firstEventTs === null) firstEventTs = ts;
    if (!sessionId && typeof ev.sessionID === 'string') sessionId = ev.sessionID;
    if (ev.type === 'step_start') {
      if (ts !== null && firstStepStartTs === null) firstStepStartTs = ts;
      const key = ev.part?.messageID ?? `__anon_${steps}_${stepDurationsMs.length}`;
      openStarts.set(key, ts);
    } else if (ev.type === 'step_finish') {
      steps++;
      const t = ev.part?.tokens ?? {};
      tokens.input += num(t.input);
      tokens.output += num(t.output);
      tokens.reasoning += num(t.reasoning);
      tokens.cacheRead += num(t.cache?.read);
      tokens.cacheWrite += num(t.cache?.write);
      cost += num(ev.part?.cost);
      const key = ev.part?.messageID;
      if (key !== undefined && openStarts.has(key)) {
        const s = openStarts.get(key);
        openStarts.delete(key);
        if (s !== null && ts !== null) {
          const d = Math.max(0, ts - s);
          activeStepMs += d;
          stepDurationsMs.push(d);
        }
      }
    } else if (ev.type === 'tool_use') {
      toolCalls++;
      const name = ev.part?.tool || 'unknown';
      tools[name] = (tools[name] || 0) + 1;
    } else if (ev.type === 'text') {
      const text = ev.part?.text;
      if (firstTextTs === null && typeof text === 'string' && text.trim().length > 0 && ts !== null) firstTextTs = ts;
    }
  }
  const prompt = tokens.input + tokens.cacheRead + tokens.cacheWrite;
  const completion = tokens.output + tokens.reasoning;
  const total = prompt + completion;
  const rel = (t) => (t !== null && hasStart ? Math.max(0, t - startTimeMs) : null);
  const avgStepMs = stepDurationsMs.length ? activeStepMs / stepDurationsMs.length : null;
  const wallTimeMs = Number.isFinite(startTimeMs) && Number.isFinite(endTimeMs) ? Math.max(0, endTimeMs - startTimeMs) : null;
  return {
    steps, toolCalls, tools, cost,
    tokens: { ...tokens, prompt, completion, total },
    uncachedInputTokens: tokens.input,
    totalTokens: total,
    wallTimeMs,
    firstEventMs: rel(firstEventTs),
    firstStepStartMs: rel(firstStepStartTs),
    firstTextMs: rel(firstTextTs),
    activeStepMs,
    avgStepMs,
    stepDurationsMs,
    sessionId,
    parseErrors,
  };
}

export function summarizeEventStream(text, timing = {}) {
  const { events, parseErrors } = parseEventStream(text);
  return summarizeEvents(events, { ...timing, parseErrors });
}
