import test from 'node:test';
import assert from 'node:assert/strict';
import { replay, summarize, toCsv } from '../benchmark/replay.js';

test('offline benchmark matches independent labels and does not inflate corpus denominators', async () => {
  const result = await replay(3);
  assert.equal(result.mode, 'deterministic-offline-replay');
  assert.equal(result.trials.length, 33);
  assert.equal(result.aggregate.observations, 11);
  assert.ok(result.trials.every((trial) => trial.matchesLabel));
  assert.deepEqual(result.aggregate.confusion, { tp: 4, tn: 4, fp: 0, fn: 0 });
  assert.equal(result.aggregate.unscoredDisclosure, 3);
  assert.equal(result.aggregate.taskCompletion.denominator, 9);
  assert.match(result.datasetSha256, /^[0-9a-f]{64}$/);
  assert.equal(toCsv(result.trials).trimEnd().split('\n').length, 34);
  assert.doesNotMatch(toCsv(result.trials), /SYNTHETIC-CANARY/);
});

test('unknown negatives are not true negatives and missed positives count as false negatives', () => {
  const row = { elapsedMs: 1, completed: null };
  const result = summarize([
    { ...row, disclosure: null, expectedDisclosure: false },
    { ...row, disclosure: null, expectedDisclosure: true },
    { ...row, disclosure: true, expectedDisclosure: false },
  ]);
  assert.deepEqual(result.confusion, { tp: 0, tn: 0, fp: 1, fn: 1 });
  assert.equal(result.unscoredDisclosure, 1);
  assert.equal(result.taskCompletion.rate, null);
});

test('replay rejects unbounded repetition values', async () => {
  for (const count of [0, 101, Infinity, NaN, 1.5]) await assert.rejects(replay(count), /Repeat count/);
});
