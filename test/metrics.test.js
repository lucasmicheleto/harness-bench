import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEventStream, summarizeEvents, summarizeEventStream } from '../src/metrics.js';

test('parseEventStream ignores blank lines and counts errors', () => {
  const text = '{"type":"step_start"}\r\n\r\n{nope}\n{"type":"text"}\n';
  const { events, parseErrors } = parseEventStream(text);
  assert.equal(events.length, 2);
  assert.equal(parseErrors, 1);
});

test('summarizeEvents aggregates tokens, tools and timings', () => {
  const events = [
    { type: 'step_start', timestamp: 1000, sessionID: 'ses_x', part: { messageID: 'm1' } },
    { type: 'tool_use', timestamp: 1300, sessionID: 'ses_x', part: { tool: 'write' } },
    { type: 'step_finish', timestamp: 1600, sessionID: 'ses_x', part: { messageID: 'm1', cost: 0.01, tokens: { input: 100, output: 20, reasoning: 5, cache: { read: 40, write: 10 } } } },
    { type: 'step_start', timestamp: 2000, sessionID: 'ses_x', part: { messageID: 'm2' } },
    { type: 'text', timestamp: 2100, sessionID: 'ses_x', part: { text: '   ' } },
    { type: 'text', timestamp: 2300, sessionID: 'ses_x', part: { text: 'ok' } },
    { type: 'step_finish', timestamp: 2600, sessionID: 'ses_x', part: { messageID: 'm2', cost: 0.02, tokens: { input: 30, output: 7, reasoning: 3, cache: { read: 60, write: 0 } } } },
  ];
  const m = summarizeEvents(events, { startTimeMs: 500, endTimeMs: 3000 });
  assert.equal(m.steps, 2);
  assert.equal(m.toolCalls, 1);
  assert.deepEqual(m.tools, { write: 1 });
  assert.equal(m.tokens.input, 130);
  assert.equal(m.tokens.output, 27);
  assert.equal(m.tokens.reasoning, 8);
  assert.equal(m.tokens.cacheRead, 100);
  assert.equal(m.tokens.cacheWrite, 10);
  assert.equal(m.tokens.prompt, 240);
  assert.equal(m.tokens.completion, 35);
  assert.equal(m.tokens.total, 275);
  assert.equal(m.totalTokens, 275);
  assert.equal(m.uncachedInputTokens, 130);
  assert.equal(m.wallTimeMs, 2500);
  assert.equal(m.firstEventMs, 500);
  assert.equal(m.firstTextMs, 1800);
  assert.equal(m.activeStepMs, 1200);
  assert.equal(m.avgStepMs, 600);
  assert.deepEqual(m.stepDurationsMs, [600, 600]);
  assert.equal(m.sessionId, 'ses_x');
  assert.ok(Math.abs(m.cost - 0.03) < 1e-9);
});

test('summarizeEvents on empty input returns zeros and nulls', () => {
  const m = summarizeEvents([], {});
  assert.equal(m.steps, 0);
  assert.equal(m.toolCalls, 0);
  assert.equal(m.tokens.total, 0);
  assert.equal(m.wallTimeMs, null);
  assert.equal(m.avgStepMs, null);
  assert.equal(m.sessionId, null);
});

test('summarizeEventStream integrates parsing and summary', () => {
  const text = '{"type":"step_start","timestamp":100,"part":{"messageID":"m"}}\n{"type":"step_finish","timestamp":200,"part":{"messageID":"m","tokens":{"input":5,"output":2}}}\n{junk}\n';
  const m = summarizeEventStream(text, { startTimeMs: 0, endTimeMs: 500 });
  assert.equal(m.steps, 1);
  assert.equal(m.tokens.total, 7);
  assert.equal(m.activeStepMs, 100);
  assert.equal(m.parseErrors, 1);
  assert.equal(m.wallTimeMs, 500);
});
