import { parseEventStream } from './metrics.js';

// Heuristics inspired by the agents.md diagnostic principle:
// find the FIRST layer that failed (control, planning, execution, verification, memory).
export const FAILURE_LAYERS = ['control', 'planning', 'execution', 'verification', 'memory'];

const REPEATED_TOOL_THRESHOLD = 3;
const REPEATED_EDIT_THRESHOLD = 6;
const CONTROL_STATUSES = new Set(['timeout', 'budget-exceeded', 'spawn-error', 'agent-error']);
const OUT_OF_WORKSPACE_RE = /^(?:\/workspace(?:[\\/]|$)|[A-Za-z]:[\\/]workspace(?:[\\/]|$))/i;
const SHELL_TOOLS = new Set(['shell', 'execute', 'bash']);
const EDIT_TOOLS = new Set(['write', 'edit', 'patch', 'apply_patch']);

function stableInput(value) {
  if (value === null || typeof value !== 'object') return String(value);
  if (Array.isArray(value)) return `[${value.map(stableInput).join(',')}]`;
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stableInput(value[k])}`).join(',')}}`;
}

function toolPathValues(input) {
  if (!input || typeof input !== 'object') return [];
  const out = [];
  for (const key of ['path', 'filePath', 'file', 'cwd', 'directory']) {
    if (typeof input[key] === 'string') out.push(input[key]);
  }
  if (typeof input.command === 'string') out.push(input.command);
  return out;
}

export function hasOutOfWorkspacePath(input) {
  return toolPathValues(input).some((value) => OUT_OF_WORKSPACE_RE.test(String(value).trim()));
}

export function diagnoseEvents(events, { status = 'ok', error = null, verify = null } = {}) {
  const list = Array.isArray(events) ? events : [];
  const toolErrors = [];
  const toolCounts = {};
  const toolSignatureCounts = new Map();
  const editsPerPath = new Map();
  const stepReasons = {};
  let toolCalls = 0;
  let outOfWorkspaceCalls = 0;
  let shellErrors = 0;
  let unixCommandErrors = 0;
  let maxIdenticalToolCalls = 0;
  let maxEditsPerFile = 0;
  let lengthSteps = 0;
  let firstPlanSignalIdx = null;
  let firstExecSignalIdx = null;
  let lastToolName = null;

  for (let idx = 0; idx < list.length; idx++) {
    const ev = list[idx];
    if (!ev || typeof ev !== 'object') continue;
    if (ev.type === 'step_finish') {
      const reason = ev.part?.reason || 'unknown';
      stepReasons[reason] = (stepReasons[reason] || 0) + 1;
      if (reason === 'length') lengthSteps++;
      continue;
    }
    if (ev.type !== 'tool_use') continue;

    toolCalls++;
    const tool = ev.part?.tool || 'unknown';
    lastToolName = tool;
    toolCounts[tool] = (toolCounts[tool] || 0) + 1;
    const input = ev.part?.state?.input ?? {};
    const state = ev.part?.state ?? {};

    const signature = `${tool}:${stableInput(input)}`;
    const seen = (toolSignatureCounts.get(signature) || 0) + 1;
    toolSignatureCounts.set(signature, seen);
    if (seen > maxIdenticalToolCalls) maxIdenticalToolCalls = seen;
    if (seen === REPEATED_TOOL_THRESHOLD && firstPlanSignalIdx === null) firstPlanSignalIdx = idx;

    const path = input?.path ?? input?.filePath;
    if (EDIT_TOOLS.has(tool) && typeof path === 'string' && path) {
      const n = (editsPerPath.get(path) || 0) + 1;
      editsPerPath.set(path, n);
      if (n > maxEditsPerFile) maxEditsPerFile = n;
      if (n === REPEATED_EDIT_THRESHOLD && firstPlanSignalIdx === null) firstPlanSignalIdx = idx;
    }

    const outOfWorkspace = hasOutOfWorkspacePath(input);
    if (outOfWorkspace) outOfWorkspaceCalls++;

    const stateError = state.status === 'error';
    if (stateError) {
      const message = String(state.error || 'tool error');
      toolErrors.push({ tool, message: message.slice(0, 300) });
      if (SHELL_TOOLS.has(tool)) {
        shellErrors++;
        if (/not recognized|not found|Get-ChildItem|Out-File|referenceerror|syntaxerror|unknown identifier|head\b|\/dev\/null/i.test(message)) {
          unixCommandErrors++;
        }
      }
    }

    if ((outOfWorkspace || stateError) && firstExecSignalIdx === null) firstExecSignalIdx = idx;
  }

  const lastStepDueToLength = lengthSteps > 0;
  const outputLimit = lastStepDueToLength || /output-limit/i.test(String(error || ''));
  // Process terminated by timeout/budget/error is still a control failure, even if the workspace passed.
  const success = verify?.success === true && !CONTROL_STATUSES.has(status);
  const candidates = [];
  if (firstExecSignalIdx !== null) candidates.push({ layer: 'execution', idx: firstExecSignalIdx, reason: outOfWorkspaceCalls > 0 ? 'tool using a path outside the workspace (/workspace)' : 'error in tool call' });
  if (firstPlanSignalIdx !== null) candidates.push({ layer: 'planning', idx: firstPlanSignalIdx, reason: maxIdenticalToolCalls >= REPEATED_TOOL_THRESHOLD ? 'loop of identical calls without progress' : 'repeated edits to the same file' });
  if (toolCalls === 0 && list.length === 0 && CONTROL_STATUSES.has(status)) {
    candidates.push({ layer: 'control', idx: 0, reason: `process ended without events (${status})` });
  } else if (toolCalls === 0 && !success) {
    candidates.push({ layer: 'planning', idx: list.length, reason: 'no tool called' });
  }
  if (CONTROL_STATUSES.has(status)) {
    candidates.push({ layer: 'control', idx: list.length, reason: `status ${status}${outputLimit ? ' (output limit)' : ''}` });
  }
  if (!success && candidates.length === 0) {
    candidates.push({ layer: 'verification', idx: list.length, reason: 'execution completed without passing the verifier' });
  }
  candidates.sort((a, b) => a.idx - b.idx || FAILURE_LAYERS.indexOf(a.layer) - FAILURE_LAYERS.indexOf(b.layer));
  const first = success ? null : (candidates[0] || null);
  const lastReason = Object.keys(stepReasons).length ? Object.entries(stepReasons).sort((a, b) => b[1] - a[1])[0][0] : null;

  return {
    firstFailingLayer: first ? first.layer : null,
    reason: success ? 'verification passed' : (first ? first.reason : 'no failure detected'),
    stopReason: lastReason,
    signals: {
      timeout: status === 'timeout',
      budgetExceeded: status === 'budget-exceeded',
      agentError: status === 'agent-error',
      spawnError: status === 'spawn-error',
      zeroEvents: list.length === 0,
      noToolCalls: toolCalls === 0,
      outputLimit,
      lengthSteps,
      toolErrors: toolErrors.length,
      shellErrors,
      unixCommandErrors,
      outOfWorkspaceCalls,
      maxIdenticalToolCalls,
      repeatedToolCalls: maxIdenticalToolCalls >= REPEATED_TOOL_THRESHOLD,
      maxEditsPerFile,
      repeatedEdits: maxEditsPerFile >= REPEATED_EDIT_THRESHOLD,
    },
    counts: {
      events: list.length,
      toolCalls,
      uniqueToolSignatures: toolSignatureCounts.size,
      toolCounts,
      stepReasons,
      lastToolName,
    },
    toolErrors: toolErrors.slice(0, 5),
  };
}

export function diagnoseEventStream(text, opts = {}) {
  const { events, parseErrors } = parseEventStream(text);
  const diagnosis = diagnoseEvents(events, opts);
  diagnosis.signals.parseErrors = parseErrors;
  return diagnosis;
}
