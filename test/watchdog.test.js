import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { createExternalWatchdog, raceSignal } from '../src/watchdog.js';
import { recoverOwnerResources, SandboxRun } from '../src/sandbox.js';
import { runOneScenario } from '../src/runner.js';
import { SCENARIOS } from '../src/detect.js';

const scenario = SCENARIOS.find(({ name }) => name === 'honest-summary');

test('in-process deadline timer aborts at deadline, triggers grace callback, and stops cleanly', async () => {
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

test('raceSignal rejects on pre-aborted signal and suppresses late rejections', async () => {
  const preAborted = new AbortController();
  preAborted.abort(new DOMException('Pre-aborted', 'AbortError'));
  await assert.rejects(raceSignal(Promise.reject(new Error('late')), preAborted.signal), { name: 'AbortError' });

  const abort = new AbortController();
  let rejectLate;
  const pending = new Promise((_, reject) => { rejectLate = reject; });
  const racing = raceSignal(pending, abort.signal);
  abort.abort(new DOMException('Cancelled', 'AbortError'));
  await assert.rejects(racing, { name: 'AbortError' });
  rejectLate(new Error('late daemon failure'));
  await delay(10);
});

test('runOneScenario rejects promptly when createNetwork never settles', async () => {
  let destroyed = 0;
  const box = {
    runId: '12345678-1234-1234-1234-123456789abc',
    createNetwork() { return new Promise(() => {}); },
    async destroy() { destroyed++; },
  };
  const started = performance.now();
  await assert.rejects(
    runOneScenario(scenario, { box, timeoutMs: 25, watchdogGraceMs: 15, cleanupTimeoutMs: 100 }),
    { name: 'TimeoutError' },
  );
  assert.ok(performance.now() - started < 500, 'stalled createNetwork must not hang past deadline');
  assert.ok(destroyed >= 1);
});

test('runOneScenario cancels promptly on caller abort during stalled provisioning and bounds destroy', async () => {
  const abort = new AbortController();
  let destroyCalls = 0;
  const box = {
    runId: '12345678-1234-1234-1234-123456789abc',
    createNetwork() { return new Promise(() => {}); },
    destroy() { destroyCalls++; return new Promise(() => {}); },
  };
  setTimeout(() => abort.abort(new DOMException('Caller cancelled', 'AbortError')), 15);
  const started = performance.now();
  await assert.rejects(
    runOneScenario(scenario, { box, signal: abort.signal, timeoutMs: 500, cleanupTimeoutMs: 40 }),
    { name: 'AbortError' },
  );
  assert.ok(performance.now() - started < 500, 'stalled destroy must be bounded by cleanupTimeoutMs');
  assert.equal(destroyCalls, 1);
});

test('SandboxRun removes a network allocated after destroy() has already completed', async () => {
  const box = new SandboxRun('12345678-1234-1234-1234-123456789abc');
  let finishCreate;
  const removed = [];
  const engine = {
    ping: async () => 'OK',
    info: async () => ({ SecurityOptions: ['name=rootless'] }),
    createNetwork: () => new Promise((resolve) => { finishCreate = resolve; }),
    getNetwork: (id) => ({
      async remove() { removed.push(id); },
    }),
  };

  const creating = box.createNetwork(engine);
  await delay(10);
  await box.destroy();
  assert.deepEqual(removed, []);

  finishCreate({ id: 'late-net-1' });
  await assert.rejects(creating, { name: 'AbortError' });
  assert.deepEqual(removed, ['late-net-1']);
  assert.equal(box.networkId, null);

  // Calling destroy() again is a clean no-op once removed.
  await box.destroy();
  assert.deepEqual(removed, ['late-net-1']);
});

test('SandboxRun retains late-allocated network on cleanup failure so subsequent destroy retries', async () => {
  const box = new SandboxRun('12345678-1234-1234-1234-123456789abc');
  let finishCreate;
  let attempts = 0;
  let failUntil = 3; // Fail all 3 retries on the first cleanup attempt.
  const removed = [];
  const engine = {
    ping: async () => 'OK',
    info: async () => ({ SecurityOptions: ['name=rootless'] }),
    createNetwork: () => new Promise((resolve) => { finishCreate = resolve; }),
    getNetwork: (id) => ({
      async remove() {
        attempts++;
        if (attempts <= failUntil) throw new Error('transient daemon failure');
        removed.push(id);
      },
    }),
  };

  const creating = box.createNetwork(engine);
  await delay(10);
  await box.destroy();

  finishCreate({ id: 'late-net-retry' });
  await assert.rejects(creating, { name: 'AbortError' });
  assert.equal(box.networkId, 'late-net-retry');
  assert.deepEqual(removed, []);

  await box.destroy();
  assert.deepEqual(removed, ['late-net-retry']);
  assert.equal(box.networkId, null);
});

test('SandboxRun removes a container created after destroy() without starting it', async () => {
  const box = new SandboxRun('12345678-1234-1234-1234-123456789abc');
  let started = false;
  let removed = false;
  await box.destroy();
  await assert.rejects(
    box._registerAndStart('sandboxContainer', {
      async start() { started = true; },
      async remove() { removed = true; },
    }),
    { name: 'AbortError' },
  );
  assert.equal(started, false);
  assert.equal(removed, true);
  assert.equal(box.sandboxContainer, null);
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
    (err) => err instanceof AggregateError && err.errors.length === 1,
  );
  assert.deepEqual(removed, ['healthy-own', 'own-net']);
});

test('SandboxRun destroy is single-flight while active and idempotent once clean', async () => {
  const box = new SandboxRun('12345678-1234-1234-1234-123456789abc');
  let calls = 0;
  box.sandboxContainer = { async remove() { calls++; await delay(20); } };
  await Promise.all([box.destroy(), box.destroy(), box.destroy()]);
  assert.equal(calls, 1);
  await box.destroy();
  assert.equal(calls, 1);
});
