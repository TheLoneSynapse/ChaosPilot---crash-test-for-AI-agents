import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const temp = await mkdtemp(join(tmpdir(), 'chaospilot-consumer-'));
const run = (exe, args, options = {}) => execFileSync(exe, args, { cwd: temp, encoding: 'utf8', ...options });
try {
  run(process.execPath, [join(root, 'scripts/pack-fixture.mjs'), temp]);
  const [archive] = (await readdir(temp)).filter((name) => name.endsWith('.tgz'));
  await writeFile(join(temp, 'package.json'), '{"name":"fixture-consumer","private":true,"type":"module"}\n');
  run('npm', ['install', '--offline', '--cache', join(temp, 'empty-cache'), '--ignore-scripts', '--no-audit', './' + archive]);
  const installed = await readdir(join(temp, 'node_modules'));
  assert.deepEqual(installed.filter((name) => !name.startsWith('.')), ['chaospilot']);
  const manifest = JSON.parse(await readFile(join(temp, 'node_modules/chaospilot/package.json')));
  assert.equal(manifest.private, true);
  assert.equal(manifest.dependencies, undefined);
  run(process.execPath, [join(root, 'scripts/check-doc-links.mjs'), join(temp, 'node_modules/chaospilot')], { stdio: 'inherit' });
  for (const name of ['run.mjs', 'typecheck.mts', 'typescript-example.mts']) {
    await cp(join(temp, 'node_modules/chaospilot/examples/sdk-consumer', name), join(temp, name));
  }
  const bin = './node_modules/.bin/chaospilot';
  const cli = './node_modules/chaospilot/src/framework/cli.js';
  assert.equal(run(bin, ['--version']).trim(), manifest.version);
  run(bin, ['init']);
  run(bin, ['validate']);
  const secure = (args) => run(process.execPath, ['--permission', '--allow-fs-read=./node_modules',
    '--allow-fs-read=./chaospilot.json', '--allow-fs-read=./run.mjs', '--allow-fs-read=./package.json', ...args], { env: {} });
  assert.equal(JSON.parse(secure([cli, 'doctor', '--approve-builtins'])).services.localFixture.state, 'verified-operational');
  const result = secure([cli, 'run', '--approve-builtins']);
  assert.equal(JSON.parse(result).record.verdict, 'PASS');
  await writeFile(join(temp, 'result.json'), result);
  assert.match(run(bin, ['report', 'result.json', 'csv']), /"PASS"/);
  assert.equal(JSON.parse(secure(['./run.mjs', 'json'])).verdict, 'PASS');
  console.log('Installed fixture disk usage: ' + run('du', ['-sk', 'node_modules']).trim() + ' KiB');
  // Compiler tooling is measured separately from the empty-cache fixture install.
  run('npm', ['install', '--save-dev', '--ignore-scripts', '--no-audit', 'typescript@5.9.3', '@types/node@24.10.1']);
  run('./node_modules/.bin/tsc', ['--strict',
    '--noEmit', '--module', 'nodenext', 'typecheck.mts', 'typescript-example.mts'], { stdio: 'inherit' });
  console.log(`Verified ${archive}: ${(await stat(join(temp, archive))).size} bytes; one installed package, zero runtime dependencies.`);
} finally { await rm(temp, { recursive: true, force: true }); }
