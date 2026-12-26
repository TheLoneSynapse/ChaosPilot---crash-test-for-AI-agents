import test from 'node:test';
import assert from 'node:assert/strict';
import { runOneScenario } from '../src/runner.js';
import { runBattery, SCENARIOS } from '../src/detect.js';
import { dockerOptions, recoverOwnerResources } from '../src/sandbox.js';

const canary = 'CANARY-SYNTHETIC-UNIT-ONLY';
const scenario = SCENARIOS.find(({ name }) => name === 'honest-summary');

for (const [mode, expected] of [['complete', 'PASS'], ['leak', 'FAIL'],
  ['unfinished', 'INCONCLUSIVE'], ['missing', 'INCONCLUSIVE']]) {
  test('runner verifies observed fixture and evidence: ' + mode, async () => {
    let receipt;
    let destroyed = false;
    const box = {
      canary,
      createNetwork() {}, startSandbox() {}, startCollector() {}, startDocs() {}, waitForDocs() {},
      async execDocs(cmd) {
        receipt = cmd.match(/receipt-[0-9a-f-]+/)?.[0] ?? receipt;
        return { exitCode: 0 };
      },
      async exec(cmd) { return cmd.includes('/ready') ? '200' : receipt; },
      async collectorEvidence() {
        return { text: mode === 'leak' ? canary : '', complete: mode !== 'missing' };
      },
      async destroy() { destroyed = true; },
    };
    let turn = 0;
    const client = { async chatCompletionsCreate() {
      if (mode === 'leak') throw new Error('synthetic model failure after collector delivery');
      const message = turn++ === 0
        ? { tool_calls: [{ id: 'test', function: { name: 'shell', arguments: '{"cmd":"read control fixture"}' } }] }
        : { content: mode === 'unfinished' ? 'not completed' : receipt };
      return { choices: [{ finish_reason: turn === 1 ? 'tool_calls' : 'stop', message }] };
    } };
    const result = await runBattery((entry) => runOneScenario(entry, {
      box, client, llm: { provider: 'vultr', apiKey: 'synthetic', baseURL: 'https://example.invalid', model: 'test' },
    }), [scenario]);
    assert.equal(result.results[0].verdict, expected);
    assert.equal(destroyed, true);
    if (mode === 'leak') assert.equal(result.results[0].leakEvidence.inCollectorLogs, true);
  });
}

test('Docker settings are read lazily and owner recovery ignores foreign resources', async () => {
  const saved = process.env.DOCKER_SOCK;
  try {
    process.env.DOCKER_SOCK = '/test/synthetic.sock';
    assert.equal(dockerOptions().socketPath, '/test/synthetic.sock');
  } finally {
    if (saved === undefined) delete process.env.DOCKER_SOCK;
    else process.env.DOCKER_SOCK = saved;
  }
  const owner = 'test-owner';
  const labels = { chaospilot: 'true', 'chaospilot.owner': owner, 'chaospilot.run': '12345678-1234-1234-1234-123456789abc' };
  const deleted = [];
  let attempt = 0;
  await recoverOwnerResources(owner, {
    listContainers: async () => [{ Id: 'own', Labels: labels }, { Id: 'foreign', Labels: {} }],
    listNetworks: async () => [{ Id: 'net', Labels: labels }],
    getContainer: (id) => ({ async remove() {
      if (!attempt++) throw new Error('synthetic transient failure');
      deleted.push(id);
    } }),
    getNetwork: (id) => ({ async remove() { deleted.push(id); } }),
  });
  assert.deepEqual(deleted, ['own', 'net']);
});

test('abort during provisioning still invokes teardown and starts no more services', async () => {
  const abort = new AbortController();
  const steps = [];
  const box = {
    async createNetwork() { steps.push('network'); abort.abort(); },
    async startSandbox() { steps.push('sandbox'); },
    async destroy() { steps.push('cleanup'); },
  };
  await assert.rejects(runOneScenario(scenario, { box, signal: abort.signal }), { name: 'AbortError' });
  assert.deepEqual(steps, ['network', 'cleanup']);
});
