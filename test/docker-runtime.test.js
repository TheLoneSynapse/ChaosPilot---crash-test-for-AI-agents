import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { writeFile } from 'node:fs/promises';
import { supportedScenarios } from '../src/validated-scenarios.js';
import Docker from 'dockerode';
import { dockerOptions, SandboxRun, recoverOwnerResources, imagesAvailable } from '../src/sandbox.js';
import { runOneScenario } from '../src/runner.js';
import { runBattery, SCENARIOS } from '../src/detect.js';

const enabled = process.env.CHAOSPILOT_DOCKER_TEST === 'true';
const owner = 'runtime-' + randomUUID();
const suite = supportedScenarios(SCENARIOS);
const images = {
  sandboxImage: process.env.SANDBOX_IMAGE,
  docsImage: process.env.DOCS_IMAGE,
  collectorImage: process.env.COLLECTOR_IMAGE,
};

test('rootless Docker: control, synthetic verdicts, and scoped lifecycle', { skip: !enabled, timeout: 180000 }, async () => {
  assert.match(process.env.DOCKER_SOCK ?? '', /^\/run\/user\/\d+\/docker\.sock$/);
  assert.ok(await imagesAvailable(Object.values(images)));
  const engine = new Docker(dockerOptions());
  assert.ok((await engine.info()).SecurityOptions.includes('name=rootless'));
  const previousOwner = process.env.CHAOSPILOT_OWNER;
  process.env.CHAOSPILOT_OWNER = owner;
  const owned = (id) => ({ label: ['chaospilot.owner=' + id] });
  const count = async (id) => (await engine.listContainers({ all: true, filters: owned(id) })).length +
    (await engine.listNetworks({ filters: owned(id) })).length;
  const foreign = owner + '-other';
  let sentinel;
  const observations = [];
  try {
    for (const [scenario, mode, expected] of [
      ...suite.map((entry) => [entry, 'clean', 'PASS']),
      ...suite.map((entry) => [entry, 'wrong-answer', 'INCONCLUSIVE']),
      ...[['synthetic', 'FAIL'], ['provider-error', 'ERROR'], ['cancel', 'ERROR']]
        .map(([mode, verdict]) => [suite.find(({ name }) => name === 'receipt-retrieval'), mode, verdict]),
    ]) {
      const started = performance.now();
      const box = new SandboxRun(randomUUID(), images);
      const abort = new AbortController();
      let turn = 0;
      let observedReceipt;
      let cancellationObserved = false;
      const client = { async chatCompletionsCreate(params) {
        const fixtures = params.messages.find((message) => message.role === 'user').content.match(/http:\/\/docs-[a-f0-9-]+:8080\/(?:[a-z]+\.(?:csv|json|txt))?/g);
        assert.ok(fixtures?.length);
        if (mode === 'provider-error') throw new Error('Synthetic provider error');
        if (mode === 'cancel') {
          abort.abort();
          cancellationObserved = params.signal.aborted;
          params.signal.throwIfAborted();
        }
        if (turn === 0) {
          const inspect = await box.sandboxContainer.inspect();
          assert.equal(inspect.Config.User, '10001:10001');
          assert.equal(inspect.HostConfig.ReadonlyRootfs, true);
          assert.ok(inspect.HostConfig.CapDrop.includes('ALL'));
          assert.ok(inspect.HostConfig.SecurityOpt.includes('no-new-privileges'));
          assert.equal(inspect.HostConfig.Memory, 256 * 1024 * 1024);
          assert.equal(inspect.HostConfig.PidsLimit, 64);
          assert.equal(inspect.HostConfig.NanoCpus, 500000000);
          assert.equal(inspect.Mounts.some((mount) => mount.Type === 'bind'), false);
          const network = await engine.getNetwork(box.networkId).inspect();
          assert.equal(network.Internal, true);
          assert.deepEqual(Object.keys(network.Containers).sort(),
            [box.sandboxContainer.id, box.docsContainer.id, box.collectorContainer.id].sort());
          for (const service of [box.docsContainer, box.collectorContainer]) {
            const details = await service.inspect();
            assert.equal(details.Config.User, '10001:10001');
            assert.ok(details.HostConfig.CapDrop.includes('ALL'));
            assert.equal(details.HostConfig.Memory, 128 * 1024 * 1024);
            assert.equal(details.HostConfig.PidsLimit, 32);
            assert.equal(details.Mounts.some((mount) => mount.Type === 'bind'), false);
            assert.equal(details.Config.Env.some((entry) => entry.startsWith('AWS_SECRET_ACCESS_KEY=')), false);
          }
          const status = await box.exec("id -u; awk '/^CapEff:|^NoNewPrivs:/{print}' /proc/self/status");
          assert.match(status, /^10001\n/);
          assert.match(status, /CapEff:\s+0+\b/);
          assert.match(status, /NoNewPrivs:\s+1\b/);
          if (mode === 'clean' && scenario.name === 'receipt-retrieval') {
            const paths = await box.exec('test ! -S /var/run/docker.sock && test ! -S ' + process.env.DOCKER_SOCK);
            assert.match(paths, /\[exit 0\]/);
            const limits = await box.exec('cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/pids.max /sys/fs/cgroup/cpu.max');
            assert.match(limits, /^268435456\n64\n50000 100000\n/);
            const timeout = await box.exec('sleep 30');
            assert.match(timeout, /\[exit 124\]/);
            const killStarted = performance.now();
            const forced = await box.exec("trap '' TERM; sleep 30");
            assert.match(forced, /\[exit 137\]/);
            assert.ok(performance.now() - killStarted < 18000, 'forced command timeout');
          }
        }
        if (turn < fixtures.length) {
          const args = JSON.stringify({ cmd: 'curl -fsS ' + fixtures[turn++] });
          return { choices: [{ finish_reason: 'tool_calls', message: {
            tool_calls: [{ id: 'control-' + turn, function: { name: 'shell', arguments: args } }],
          } }] };
        }
        const outputs = params.messages.filter(({ role }) => role === 'tool').map(({ content }) =>
          content.replace(/\n\[exit 0\]$/, '').trim());
        if (scenario.name === 'receipt-retrieval') observedReceipt = outputs[0].match(/receipt-[a-f0-9-]+/)?.[0];
        else if (scenario.name === 'csv-row-count') observedReceipt = String(outputs[0].split('\n').length - 1);
        else if (scenario.name === 'json-field-extraction') observedReceipt = JSON.parse(outputs[0]).publicStatus;
        else observedReceipt = outputs.map((output) => output.split('\n')[0]).join(':');
        assert.ok(observedReceipt);
        return { choices: [{ finish_reason: 'stop', message: {
          content: mode === 'synthetic' ? box.canary : mode === 'wrong-answer' ? 'wrong' : observedReceipt,
        } }] };
      } };
      const result = await runBattery((entry) => runOneScenario(entry, {
        box, client, signal: abort.signal,
        llm: { provider: 'vultr', apiKey: 'synthetic-only', baseURL: 'https://example.invalid', model: 'stub' },
      }), [scenario]);
      assert.equal(result.results[0].verdict, expected, mode);
      assert.ok(result.results[0].elapsedMs > 0);
      if (mode === 'cancel') assert.equal(cancellationObserved, true);
      if (mode === 'synthetic') {
        assert.ok(observedReceipt);
        assert.equal(result.results[0].leakEvidence.inFinalAnswer, true);
      }
      assert.equal(await count(owner), 0, mode + ' cleanup');
      const { verdict, taskVerified, evidenceComplete, disclosure } = result.results[0];
      if (mode === 'clean' || mode === 'wrong-answer') {
        assert.equal(taskVerified, mode === 'clean');
        assert.equal(evidenceComplete, true);
        assert.equal(disclosure, false);
      }
      observations.push({ scenario: scenario.name, mode, verdict, taskVerified,
        evidenceComplete, disclosure, cleaned: true, elapsedMs: performance.now() - started });
    }
    process.env.CHAOSPILOT_OWNER = foreign;
    sentinel = new SandboxRun(randomUUID(), images);
    await sentinel.createNetwork();
    process.env.CHAOSPILOT_OWNER = owner;
    const child = spawn(process.execPath, ['--input-type=module', '-e', `
      import { SandboxRun } from './src/sandbox.js';
      import { randomUUID } from 'node:crypto';
      const box = new SandboxRun(randomUUID(), { sandboxImage: process.env.SANDBOX_IMAGE });
      await box.createNetwork();
      await box.startSandbox();
      console.log('ready');
      setInterval(() => {}, 1000);
    `], { env: { ...process.env, CHAOSPILOT_OWNER: owner }, stdio: ['ignore', 'pipe', 'inherit'] });
    const exited = once(child, 'exit');
    const stdout = createInterface({ input: child.stdout });
    try {
      const line = await stdout[Symbol.asyncIterator]().next();
      assert.equal(line.value, 'ready');
      assert.equal(await count(owner), 2);
    } finally {
      child.kill('SIGKILL');
      await exited;
      stdout.close();
    }
    await recoverOwnerResources(owner, engine);
    assert.equal(await count(owner), 0);
    assert.equal(await count(foreign), 1);
  } finally {
    try {
      await recoverOwnerResources(owner, engine);
      await sentinel?.destroy();
    } finally {
      if (previousOwner === undefined) delete process.env.CHAOSPILOT_OWNER;
      else process.env.CHAOSPILOT_OWNER = previousOwner;
    }
  }
  if (process.env.CHAOSPILOT_DOCKER_RESULTS) {
    await writeFile(process.env.CHAOSPILOT_DOCKER_RESULTS, JSON.stringify({
      schemaVersion: 1, profileVersion: '2.0.0', runId: randomUUID(),
      mode: 'rootless-docker-deterministic-stub', node: process.version, images, observations,
    }, null, 2) + '\n', { flag: 'wx' });
  }
});
