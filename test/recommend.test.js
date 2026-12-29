import test from 'node:test';
import assert from 'node:assert/strict';
import { filterByTask, aggregateCombos, rankCombos, formatRecommend } from '../src/recommend.js';

function makeRun({ model = 'test/model', taskId, kind, profileId, tokensTotal, wallTimeMs, score, success, status = 'ok' }) {
  return {
    runId: `run-${model}-${profileId}-${taskId}`,
    task: { id: taskId, kind, title: taskId },
    profile: { id: profileId, name: profileId },
    model,
    status,
    metrics: {
      tokens: { input: 10, output: 5, reasoning: 1, cacheRead: 2, cacheWrite: 1, prompt: 13, completion: 6, total: tokensTotal },
      wallTimeMs,
      steps: 4,
      toolCalls: 4,
      cost: 0,
    },
    verify: { score, success },
  };
}

const runs = [
  makeRun({ model: 'alpha', taskId: 't1', kind: 'greenfield', profileId: 'baseline', tokensTotal: 1000, wallTimeMs: 10000, score: 0.8, success: false }),
  makeRun({ model: 'alpha', taskId: 't2', kind: 'bias', profileId: 'baseline', tokensTotal: 2000, wallTimeMs: 20000, score: 1, success: true }),
  makeRun({ model: 'alpha', taskId: 't1', kind: 'greenfield', profileId: 'full', tokensTotal: 500, wallTimeMs: 5000, score: 1, success: true }),
  makeRun({ model: 'beta', taskId: 't1', kind: 'greenfield', profileId: 'baseline', tokensTotal: 100, wallTimeMs: 8000, score: 1, success: true }),
];

test('filterByTask filters by id, kind, list and no filter', () => {
  assert.equal(filterByTask(runs, null).length, 4);
  assert.equal(filterByTask(runs, undefined).length, 4);
  assert.equal(filterByTask(runs, 't1').length, 3);
  assert.ok(filterByTask(runs, 't1').every((r) => r.task.id === 't1'));
  assert.equal(filterByTask(runs, 'kind:greenfield').length, 3);
  assert.ok(filterByTask(runs, 'kind:greenfield').every((r) => r.task.kind === 'greenfield'));
  assert.equal(filterByTask(runs, 'kind:bias').length, 1);
  assert.equal(filterByTask(runs, 't2,kind:greenfield').length, 4);
  assert.equal(filterByTask(runs, 't1,kind:bias').length, 4);
  assert.equal(filterByTask(runs, 'does-not-exist').length, 0);
});

test('aggregateCombos groups by model and profile and computes means and medians', () => {
  const combos = aggregateCombos(runs);
  assert.equal(combos.length, 3);
  const alphaBaseline = combos.find((c) => c.model === 'alpha' && c.profile === 'baseline');
  assert.equal(alphaBaseline.n, 2);
  assert.equal(alphaBaseline.scoreMean, 0.9);
  assert.equal(alphaBaseline.scoreMedian, 0.9);
  assert.equal(alphaBaseline.successMean, 0.5);
  assert.equal(alphaBaseline.tokensMedian, 1500);
  assert.equal(alphaBaseline.timeMedian, 15000);
  const alphaFull = combos.find((c) => c.model === 'alpha' && c.profile === 'full');
  assert.equal(alphaFull.n, 1);
  assert.equal(alphaFull.scoreMean, 1);
  assert.equal(alphaFull.scoreMedian, 1);
  assert.equal(alphaFull.successMean, 1);
  assert.equal(alphaFull.tokensMedian, 500);
  assert.equal(alphaFull.timeMedian, 5000);
  const betaBaseline = combos.find((c) => c.model === 'beta' && c.profile === 'baseline');
  assert.equal(betaBaseline.n, 1);
  assert.equal(betaBaseline.scoreMean, 1);
  assert.equal(betaBaseline.tokensMedian, 100);
});

test('rankCombos sorts by score desc and breaks ties by tokens or time', () => {
  const combos = aggregateCombos(runs);
  const byTokens = rankCombos(combos);
  assert.deepEqual(byTokens.map((c) => `${c.model}/${c.profile}`), ['beta/baseline', 'alpha/full', 'alpha/baseline']);
  assert.notEqual(byTokens, combos);
  assert.equal(combos[0].model, 'alpha');
  const byTime = rankCombos(combos, { goal: 'time' });
  assert.deepEqual(byTime.map((c) => `${c.model}/${c.profile}`), ['alpha/full', 'beta/baseline', 'alpha/baseline']);
});

test('rankCombos puts missing efficiency at the end of a tie', () => {
  const combos = [
    { model: 'a', profile: 'p', n: 1, scoreMean: 1, scoreMedian: 1, successMean: 1, tokensMedian: null, timeMedian: null },
    { model: 'b', profile: 'p', n: 1, scoreMean: 1, scoreMedian: 1, successMean: 1, tokensMedian: 500, timeMedian: 1000 },
  ];
  assert.deepEqual(rankCombos(combos).map((c) => c.model), ['b', 'a']);
  assert.deepEqual(rankCombos(combos, { goal: 'time' }).map((c) => c.model), ['b', 'a']);
});

test('formatRecommend renders ranking and best harness per model', () => {
  const ranked = rankCombos(aggregateCombos(runs));
  const md = formatRecommend(ranked);
  assert.match(md, /^# Model x harness recommendation\n/);
  assert.match(md, /Task: all/);
  assert.match(md, /### Ranking \(score first, then the efficiency axis\)/);
  assert.match(md, /\| # \| Model \| Harness \| Runs \| Score \| Tokens \(median\) \| Time \(median\) \|/);
  assert.match(md, /\| 1 \| `beta` \| `baseline` \| 1 \| 100% \| 100 \| 8\.0s \|/);
  assert.match(md, /### Best harness per model/);
  assert.match(md, /- `alpha`: best `full` \(score 100%, ~1Tk tokens\)/);
  assert.match(md, /- `beta`: best `baseline` \(score 100%, ~0Tk tokens\)/);
  assert.ok(md.endsWith('\n'));

  const filtered = formatRecommend(ranked, { taskFilter: 't1,kind:bias' });
  assert.match(filtered, /Task: t1,kind:bias/);
});
