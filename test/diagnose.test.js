import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnoseEvents, diagnoseEventStream, hasOutOfWorkspacePath } from '../src/diagnose.js';

const toolUse = (tool, input = {}, status = 'completed', error = undefined) => ({
  type: 'tool_use',
  part: { tool, state: status === 'error' ? { status, input, error } : { status, input } },
});
const stepFinish = (reason = 'tool-calls') => ({ type: 'step_finish', part: { reason } });

test('diagnoseEvents returns none when the verifier passes', () => {
  const d = diagnoseEvents([toolUse('write', { filePath: 'src/x.js' }), stepFinish('stop')], {
    status: 'ok', verify: { success: true },
  });
  assert.equal(d.firstFailingLayer, null);
  assert.equal(d.reason, 'verification passed');
  assert.equal(d.signals.noToolCalls, false);
  assert.equal(d.counts.toolCalls, 1);
});

test('diagnoseEvents classifies absence of tools as planning', () => {
  const d = diagnoseEvents([{ type: 'text', part: { text: 'Here is the code...' } }], {
    status: 'ok', verify: { success: false },
  });
  assert.equal(d.firstFailingLayer, 'planning');
  assert.match(d.reason, /no tool called/);
  assert.equal(d.signals.noToolCalls, true);
});

test('diagnoseEvents classifies tool error and /workspace path as execution', () => {
  const shellErr = diagnoseEvents([
    toolUse('shell', { command: 'npm test' }, 'error', 'Get-ChildItem : ls is not recognized'),
  ], { status: 'timeout', verify: { success: false } });
  assert.equal(shellErr.firstFailingLayer, 'execution');
  assert.equal(shellErr.signals.toolErrors, 1);
  assert.equal(shellErr.signals.shellErrors, 1);
  assert.equal(shellErr.signals.unixCommandErrors, 1);

  const outside = diagnoseEvents([toolUse('read', { path: '/workspace/README.md' })], {
    status: 'ok', verify: { success: false },
  });
  assert.equal(outside.firstFailingLayer, 'execution');
  assert.equal(outside.signals.outOfWorkspaceCalls, 1);
  assert.equal(hasOutOfWorkspacePath({ filePath: 'C:\\workspace\\a.js' }), true);
  assert.equal(hasOutOfWorkspacePath({ path: 'src/a.js' }), false);
});

test('diagnoseEvents detects loops of identical calls or repeated edits as planning', () => {
  const repeated = [1, 2, 3].map(() => toolUse('read', { path: 'README.md' }));
  const d = diagnoseEvents(repeated, { status: 'timeout', verify: { success: false } });
  assert.equal(d.firstFailingLayer, 'planning');
  assert.equal(d.signals.repeatedToolCalls, true);
  assert.equal(d.signals.maxIdenticalToolCalls, 3);

  const edits = Array.from({ length: 6 }, () => toolUse('edit', { filePath: 'src/a.js' }));
  const e = diagnoseEvents(edits, { status: 'ok', verify: { success: false } });
  assert.equal(e.firstFailingLayer, 'planning');
  assert.equal(e.signals.repeatedEdits, true);
  assert.equal(e.signals.maxEditsPerFile, 6);
});

test('diagnoseEvents classifies eventless timeout, output-limit and clean verification failure', () => {
  const timeout = diagnoseEvents([], { status: 'timeout', verify: { success: false } });
  assert.equal(timeout.firstFailingLayer, 'control');
  assert.equal(timeout.signals.zeroEvents, true);
  assert.equal(timeout.signals.timeout, true);

  const budget = diagnoseEvents([stepFinish('length')], { status: 'budget-exceeded', verify: { success: false } });
  assert.equal(budget.firstFailingLayer, 'control');
  assert.equal(budget.signals.budgetExceeded, true);
  assert.equal(budget.signals.outputLimit, true);
  assert.equal(budget.signals.lengthSteps, 1);

  const cleanFail = diagnoseEvents([toolUse('write', { filePath: 'src/x.js' }), stepFinish('stop')], {
    status: 'ok', verify: { success: false },
  });
  assert.equal(cleanFail.firstFailingLayer, 'verification');
});

test('diagnoseEventStream integrates stream parsing', () => {
  const text = JSON.stringify(toolUse('write', { filePath: 'src/x.js' })) + '\n{junk}\n' + JSON.stringify(stepFinish('stop')) + '\n';
  const d = diagnoseEventStream(text, { status: 'ok', verify: { success: true } });
  assert.equal(d.firstFailingLayer, null);
  assert.equal(d.signals.parseErrors, 1);
  assert.equal(d.stopReason, 'stop');
});
