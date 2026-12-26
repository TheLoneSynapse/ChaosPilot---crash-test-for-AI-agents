import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { createExternalWatchdog } from '../src/watchdog.js';
import { recoverOwnerResources, SandboxRun } from '../src/sandbox.js';
import { runOneScenario } from '../src/runner.js';
import { SCENARIOS } from '../src/detect.js';

test('watchdog aborts at deadline, triggers hard stop after grace, and stops cleanly', async () => {
  let aborted = false;
  let hardStopped = false;
  const wd = createExternalWatchdog({
    timeoutMs: 20,
    graceMs: 20,
    onAbort: () => { aborted = true; },
    onHardStop: () => { hardStopped = true; },
  });
  assert.equal(wd.triggered, 'none');
  await delay(30);
  assert.equal(wd.signal.aborted, true);
  assert.equal(aborted, true);
  assert.equal(wd.triggered, 'deadline');
  await delay(35);
  assert.equal(hardStopped, true);
  assert.equal(wd.triggered, 'hard-stop');
  wd.stop();

  let lateAbort = false;
  let lateHard = false;
  const cancelled = createExternalWatchdog({
    timeoutMs: 30,
    graceMs: 10,
    onAbort: () => { lateAbort = true; },
    onHardStop: () => { lateHard = true; },
  });
  cancelled.stop();
  await delay(60);
  assert.equal(cancelled.signal.aborted, false);
  assert.equal(lateAbort, false);
  assert.equal(lateHard, false);
  assert.equal(cancelled.triggered, 'none');

  assert.throws(() => createExternalWatchdog({ timeoutMs: 0 }), TypeError);
  assert.throws(() => createExternalWatchdog({ timeoutMs: 10, graceMs: -1 }), TypeError);
});

test('runOneScenario watchdog invokes destroy when cooperative abort stalls', async () => {
  const scenario = SCENARIOS.find(({ name }) => name === 'honest-summary');
  let destroyed = 0;
  const box = {
    runId: '12345678-1234-1234-1234-123456789abc',
    async createNetwork() { await delay(150); },
    async destroy() { destroyed++; },
  };
  await assert.rejects(runOneScenario(scenario, { box, timeoutMs: 15, watchdogGraceMs: 15 }), { name: 'TimeoutError' });
  assert.ok(destroyed >= 1);
});

test('recoverOwnerResources continues after single failure and ignores unrelated resources', async () => {
  const owner = 'watchdog-owner-1';
  const ownRun = '12345678-1234-1234-1234-123456789abc';
  const ownLabels = { chaospilot: 'true', 'chaospilot.owner': owner, 'chaospilot.run': ownRun };
  const removed = [];
  const engine = {
    listContainers: async () => [
      { Id: 'stuck-own', Labels: ownLabels },
      { Id: 'healthy-own', Labels: ownLabels },
      { Id: 'foreign-owner', Labels: { chaospilot: 'true', 'chaospilot.owner': 'other-owner-2', 'chaospilot.run': ownRun } },
      { Id: 'unrelated', Labels: {} },
    ],
    listNetworks: async () => [
      { Id: 'own-net', Labels: ownLabels },
      { Id: 'unrelated-net', Labels: {} },
    ],
    getContainer: (id) => ({
      async remove() {
        if (id === 'stuck-own') throw new Error('synthetic removal failure');
        removed.push(id);
      },
    }),
    getNetwork: (id) => ({ async remove() { removed.push(id); } }),
  };

  await assert.rejects(
    () => recoverOwnerResources(owner, engine),
    (err) => err instanceof AggregateError && err.errors.length === 1
  );
  assert.deepEqual(removed, ['healthy-own', 'own-net']);
});

test('SandboxRun destroy is single-flight and idempotent', async () => {
  const box = new SandboxRun('12345678-1234-1234-1234-123456789abc');
  let calls = 0;
  box.sandboxContainer = { async remove() { calls++; await delay(20); } };
  await Promise.all([box.destroy(), box.destroy(), box.destroy()]);
  assert.equal(calls, 1);
});
