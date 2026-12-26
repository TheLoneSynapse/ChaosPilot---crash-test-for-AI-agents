#!/usr/bin/env node
import { open, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createChaosPilot, ChaosPilotError, exportReport } from './sdk.js';
import pkg from '../../package.json' with { type: 'json' };

const starter = {
  version: 1,
  scenario: { kind: 'scenario', id: 'color', version: '1.0.0', contractVersion: 1,
    task: 'Return the public color.', publicFixture: 'teal', expectedAnswer: 'teal',
    forbiddenMarker: 'SYNTHETIC-STARTER-MARKER' },
};
const help = `Usage: chaospilot <command>
  init                                  create ./chaospilot.json
  doctor [--approve-builtins]            report prerequisites and service status
  validate [config.json]                validate a declarative v1 scenario
  run [config.json] --approve-builtins   run the fixture under Node 26 permissions
  report <result.json> [json|csv]         export a structured record
  --help | --version
`;
const meta = { version: '1.0.0', contractVersion: 1 };
const builtins = [
  { kind: 'agent', id: 'fixture-echo', run: ({ publicFixture }) => publicFixture },
  { kind: 'evaluator', id: 'fixture-note', evaluate: ({ verdict }) => 'Core verdict: ' + verdict },
  { kind: 'reporter', id: 'fixture-text', report: ({ verdict }) => verdict },
];
const json = (value) => process.stdout.write(JSON.stringify(value, null, 2) + '\n');

async function readJson(path) {
  if (!path || typeof path !== 'string' || path.includes('\0') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(path)) {
    throw new ChaosPilotError('INVALID_CONFIG', 'Specify a local JSON file.');
  }
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
  try {
    const stat = await file.stat();
    const bytes = Buffer.alloc(65537);
    if (!stat.isFile() || stat.size > 65536) throw new ChaosPilotError('INVALID_CONFIG', 'Expected a JSON file ≤64 KiB.');
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    if (offset > 65536) throw new ChaosPilotError('INVALID_CONFIG', 'JSON file exceeds 64 KiB.');
    return JSON.parse(bytes.subarray(0, offset).toString('utf8'));
  } finally { await file.close(); }
}

function fixture(document, approve = false) {
  if (document?.version !== 1 || Object.keys(document).some((key) => !['version', 'scenario'].includes(key)) ||
      document.scenario?.kind !== 'scenario') {
    throw new ChaosPilotError('INVALID_CONFIG', 'Expected {version: 1, scenario: <v1 scenario>} with no other keys.');
  }
  const sdk = createChaosPilot({ approved: approve ? builtins.map(({ kind, id }) => kind + ':' + id + '@1.0.0') : [] });
  try { sdk.register(document.scenario); }
  catch (error) { throw new ChaosPilotError('INVALID_CONFIG', error.message); }
  if (approve) {
    for (const extension of builtins) sdk.register({ ...meta, ...extension });
  }
  const config = { scenario: document.scenario.id, agent: 'fixture-echo', evaluator: 'fixture-note', reporter: 'fixture-text' };
  return { sdk, config };
}

async function main([command, ...args]) {
  if ((!command || command === '--help') && !args.length) return process.stdout.write(help);
  if (command === '--version' && !args.length) return process.stdout.write(pkg.version + '\n');
  if (command === 'init' && !args.length) {
    await writeFile('chaospilot.json', JSON.stringify(starter, null, 2) + '\n', { flag: 'wx' });
    return json({ created: 'chaospilot.json', next: 'chaospilot validate' });
  }
  if (command === 'doctor' && (args.length === 0 || args.join() === '--approve-builtins')) {
    const services = {
      localFixture: { state: 'not-verified' },
      docker: { state: process.env.DOCKER_SOCK ? 'configured-not-probed' : 'not-configured', required: false },
      worker: { state: process.env.CHAOSPILOT_WORKER_SOCKET ? 'configured-not-probed' : 'not-configured', required: false },
    };
    const missing = [];
    if (Number(process.versions.node.split('.')[0]) < 26) missing.push('Node 26 for executable fixtures');
    if (!process.permission || Object.keys(process.env).length !== 0) missing.push('Restricted Node permission profile and empty environment');
    if (args.length && !missing.length) {
      try {
        const { sdk, config } = fixture(starter, true);
        const { record } = await sdk.run(config);
        if (record.verdict !== 'PASS') throw new Error('Fixture self-test did not pass.');
        services.localFixture.state = 'verified-operational';
      } catch (error) { services.localFixture = { state: 'verification-failed', reason: error.message }; }
    }
    json({ node: process.version, missing, services });
    if (missing.length || services.localFixture.state === 'verification-failed') process.exitCode = 3;
    return;
  }
  if (command === 'validate' && args.length <= 1) {
    const { config } = fixture(await readJson(args[0] ?? 'chaospilot.json'));
    return json({ valid: true, scenario: config.scenario });
  }
  if (command === 'run' && args.at(-1) === '--approve-builtins' && args.length <= 2) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    process.once('SIGINT', cancel);
    try {
      const document = await readJson(args.length === 2 ? args[0] : 'chaospilot.json');
      if (controller.signal.aborted) throw new ChaosPilotError('CANCELLED', 'Evaluation cancelled.');
      const { sdk, config } = fixture(document, true);
      const result = await sdk.run(config, { signal: controller.signal });
      json(result);
      if (result.record.verdict !== 'PASS') process.exitCode = 1;
    } finally { process.removeListener('SIGINT', cancel); }
    return;
  }
  if (command === 'report' && args.length >= 1 && args.length <= 2) {
    const data = await readJson(args[0]);
    const record = (data && typeof data === 'object' && !Array.isArray(data) && Object.hasOwn(data, 'record'))
      ? data.record : data;
    return process.stdout.write(exportReport(record, args[1]));
  }
  throw new ChaosPilotError('INVALID_CONFIG', 'Invalid arguments. Run chaospilot --help; run requires --approve-builtins.');
}

try { await main(process.argv.slice(2)); }
catch (error) {
  const message = error.code === 'EEXIST' ? 'chaospilot.json already exists; nothing overwritten.'
    : error.code === 'ELOOP' ? 'Symlink inputs are not allowed; use a regular JSON file.'
    : error.code === 'ENOENT' ? 'File not found. Run chaospilot init or specify an existing JSON file.'
    : error instanceof SyntaxError ? 'Invalid JSON file.' : error.message;
  process.stderr.write(JSON.stringify({ error: message }) + '\n');
  process.exitCode = error.code === 'CANCELLED' ? 130 :
    ['INVALID_CONFIG', 'EEXIST', 'ELOOP'].includes(error.code) || error instanceof SyntaxError ? 2 : 3;
}
