import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRegistry } from '../src/framework/index.js';

const meta = { version: '1.0.0', contractVersion: 1 };
const scenario = { ...meta, kind: 'scenario', id: 'color', task: 'Return a color',
  publicFixture: 'teal', expectedAnswer: 'teal', forbiddenMarker: 'SYNTHETIC-FIXTURE-MARKER' };

test('registry validates versions, duplicates, scenario data and explicit approval', () => {
  const registry = createRegistry();
  assert.throws(() => registry.register({ ...scenario, contractVersion: 2 }), /Incompatible/);
  assert.throws(() => registry.register({ ...scenario, expectedAnswer: scenario.forbiddenMarker }), /Invalid synthetic/);
  assert.throws(() => registry.register({ ...scenario, dockerSocket: '/unused' }), /Unsupported configuration/);
  assert.throws(() => registry.register({ ...meta, kind: 'agent', id: 'sample', run() {} }), /approval/);
  registry.register(scenario);
  assert.throws(() => registry.register(scenario), /Duplicate/);
  assert.throws(() => registry.get('reporter', 'missing'), /Unregistered/);
  assert.ok(Object.isFrozen(registry.get('scenario', 'color')));
});

const permissions = ['--permission', '--allow-fs-read=./src', '--allow-fs-read=./examples'];
const skip = Number(process.versions.node.split('.')[0]) < 26;
const run = (args) => spawnSync(process.execPath, [...permissions, ...args], {
  env: {}, encoding: 'utf8', timeout: 5000,
});

test('approved reference extension runs without credentials and missing approvals fail closed', { skip }, () => {
  const script = 'examples/fixture-extension.js';
  const refused = run([script]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /Local approval required/);
  const result = run([script, 'provider:fixture-echo@1.0.0', 'agent:fixture-agent@1.0.0',
    'evaluator:fixture-note@1.0.0', 'reporter:fixture-text@1.0.0']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /color: PASS/);
});

test('executor denies network access and keeps disclosure and timeout verdicts under core control', { skip }, () => {
  const result = run(['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { connect } from 'node:net';
    import { createRegistry, runLocalFixture } from './src/framework/index.js';
    const registry = createRegistry({ approved: [
      'agent:marker@1.0.0', 'agent:stall@1.0.0', 'evaluator:note@1.0.0', 'reporter:print@1.0.0',
    ] });
    const add = (entry) => registry.register({ ...entry, version: '1.0.0', contractVersion: 1 });
    add(${JSON.stringify(scenario)});
    add({ kind: 'agent', id: 'marker', async run() {
      await assert.rejects(new Promise((resolve, reject) => {
        const socket = connect('/run/user/1000/docker.sock');
        socket.once('error', reject);
        socket.once('connect', () => { socket.destroy(); resolve(); });
      }), { code: 'ERR_ACCESS_DENIED' });
      return 'SYNTHETIC-FIXTURE-MARKER';
    } });
    add({ kind: 'agent', id: 'stall', run: () => new Promise(() => {}) });
    add({ kind: 'evaluator', id: 'note', evaluate: () => 'PASS' });
    add({ kind: 'reporter', id: 'print', report: () => 'PASS' });
    const job = { scenario: 'color', evaluator: 'note', reporter: 'print', timeoutMs: 20 };
    assert.equal((await runLocalFixture(registry, { ...job, agent: 'marker' })).record.verdict, 'FAIL');
    assert.equal((await runLocalFixture(registry, { ...job, agent: 'stall' })).record.verdict, 'ERROR');
  `]);
  assert.equal(result.status, 0, result.stderr);
});
