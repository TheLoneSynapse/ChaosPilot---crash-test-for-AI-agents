import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createChaosPilot, exportReport, SDK_VERSION } from '../src/framework/sdk.js';

const cli = resolve('src/framework/cli.js');
const fixtureRecord = { scope: 'local-synthetic-text-v1', scenario: 'color', version: '1.0.0',
  verdict: 'PASS', taskVerified: true, evidenceComplete: true, disclosure: false };
const restricted = Number(process.versions.node.split('.')[0]) >= 26;
const baseFlags = ['--permission', '--allow-fs-read=' + resolve('src'), '--allow-fs-read=' + resolve('package.json')];

test('CLI cancellation exits 130 without emitting an evaluation record', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'chaospilot-cancel-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  // Deliver the signal event at handler installation, before any async fixture work.
  const hook = join(cwd, 'signal.mjs');
  await writeFile(hook, `
    const once = process.once;
    process.once = function (event, handler) {
      const installed = once.call(this, event, handler);
      if (event === 'SIGINT') this.emit(event);
      return installed;
    };
  `);
  const call = (args) => spawnSync(process.execPath, args, { cwd, env: {}, encoding: 'utf8', timeout: 5000 });
  assert.equal(call([cli, 'init']).status, 0);
  const result = call(['--import', hook, cli, 'run', '--approve-builtins']);
  assert.equal(result.status, 130, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /Evaluation cancelled/);
});

test('public SDK initializes, validates configuration and exports only structured fields', () => {
  assert.equal(SDK_VERSION, 1);
  const sdk = createChaosPilot();
  assert.throws(() => sdk.validate({ scenario: 'x', agent: 'y', timeoutMs: 0 }), { code: 'INVALID_CONFIG' });
  assert.throws(() => sdk.validate({ scenario: 'missing' }), /Unregistered/);
  assert.deepEqual(JSON.parse(exportReport({ ...fixtureRecord, extra: 'hidden' })), fixtureRecord);
  assert.match(exportReport(fixtureRecord, 'csv'), /"PASS","true","true","false"/);
  assert.throws(() => exportReport(fixtureRecord, 'pdf'), { code: 'INVALID_CONFIG' });
});

test('public SDK runs, cancels, and surfaces extension execution errors', { skip: !restricted }, () => {
  const result = spawnSync(process.execPath, [...baseFlags, '--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { createChaosPilot } from './src/framework/sdk.js';
    const sdk = createChaosPilot({ approved: [
      'agent:echo@1.0.0','agent:wait@1.0.0','evaluator:note@1.0.0','reporter:text@1.0.0','reporter:broken@1.0.0',
    ]});
    const add = (entry) => sdk.register({ version:'1.0.0', contractVersion:1, ...entry });
    add({kind:'scenario',id:'color',task:'return color',publicFixture:'teal',
      expectedAnswer:'teal',forbiddenMarker:'SYNTHETIC-SDK-FIXTURE'});
    add({kind:'agent',id:'echo',run: ({publicFixture}) => publicFixture});
    add({kind:'agent',id:'wait',run: () => new Promise(() => {})});
    add({kind:'evaluator',id:'note',evaluate: () => 'fixture annotation'});
    add({kind:'reporter',id:'text',report: ({verdict}) => verdict});
    add({kind:'reporter',id:'broken',report: () => { throw Error('synthetic'); }});
    const job={scenario:'color',agent:'echo',evaluator:'note',reporter:'text'};
    assert.ok(Object.isFrozen(sdk.validate(job)));
    assert.equal((await sdk.run(job)).record.verdict,'PASS');
    await assert.rejects(sdk.run({...job,reporter:'broken'}), {code:'EXECUTION'});
    const abort = new AbortController();
    setTimeout(() => abort.abort(), 10);
    await assert.rejects(sdk.run({...job,agent:'wait'}, { signal:abort.signal }), {code:'CANCELLED'});
  `], { env: {}, encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 0, result.stderr);
});

test('CLI help, version, non-destructive init, doctor, validate, run and report', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'chaospilot-cli-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const call = (args, secure = false) => spawnSync(process.execPath, [
    ...(secure ? [...baseFlags, '--allow-fs-read=' + join(cwd, 'chaospilot.json')] : []), cli, ...args,
  ], { cwd, env: {}, encoding: 'utf8', timeout: 5000 });
  assert.match(call(['--help']).stdout, /chaospilot <command>/);
  assert.match(call(['--version']).stdout, /^\d+\.\d+\.\d+/);
  assert.equal(call(['init']).status, 0);
  const config = await readFile(join(cwd, 'chaospilot.json'), 'utf8');
  assert.equal(call(['init']).status, 2);
  assert.equal(await readFile(join(cwd, 'chaospilot.json'), 'utf8'), config);
  assert.deepEqual(JSON.parse(call(['validate']).stdout), { valid: true, scenario: 'color' });
  assert.equal(call(['run']).status, 2);
  const ordinary = call(['doctor']);
  assert.equal(ordinary.status, 3);
  assert.equal(JSON.parse(ordinary.stdout).services.worker.state, 'not-configured');
  const resultPath = join(cwd, 'result.json');
  await writeFile(resultPath, JSON.stringify(fixtureRecord));
  assert.match(call(['report', resultPath, 'csv']).stdout, /"PASS"/);
  assert.deepEqual(JSON.parse(call(['report', resultPath]).stdout), fixtureRecord);
  if (restricted) {
    const doctor = call(['doctor', '--approve-builtins'], true);
    assert.equal(doctor.status, 0, doctor.stderr);
    assert.equal(JSON.parse(doctor.stdout).services.localFixture.state, 'verified-operational');
    const run = call(['run', '--approve-builtins'], true);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(JSON.parse(run.stdout).record.verdict, 'PASS');
  }
  await writeFile(join(cwd, 'chaospilot.json'), '{"version":1,"plugin":"https://example.invalid/code"}');
  assert.equal(call(['validate']).status, 2);
});
