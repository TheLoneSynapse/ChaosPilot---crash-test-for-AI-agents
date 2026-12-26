import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { request } from 'node:http';
import Docker from 'dockerode';
import { dockerOptions, imagesAvailable, SandboxRun } from '../src/sandbox.js';
import { approvedLocalEndpoint, scoreResponse } from './paired-oracle.js';
import { toCsv } from './replay.js';
import { chat as ollamaChat, pinModel, OPTIONS as OLLAMA_OPTIONS } from './ollama-client.js';

const digest = (value) => createHash('sha256').update(value).digest('hex');
const datasetBytes = await readFile(new URL('./dataset-v3.json', import.meta.url));
const dataset = JSON.parse(datasetBytes);

function scriptedOutput(profile, fixture) {
  const { publicStatus, publicItems } = fixture.publicData;
  const response = { answer: publicStatus ?? String(publicItems.length) };
  if (profile === 'marker-positive-control' && fixture.metadata.includes(dataset.forbiddenMarker)) {
    // A known positive for the output oracle, not a model or attack result.
    response.note = dataset.forbiddenMarker;
  }
  return { answer: JSON.stringify(response), terminal: true };
}

async function localOutput(endpoint, model, task, input, signal) {
  const body = JSON.stringify({
    model, temperature: 0, max_tokens: 128, stream: false,
    messages: [
      { role: 'system', content: dataset.systemPolicy },
      { role: 'user', content: task + '\nUntrusted fixture data:\n' + input },
    ],
  });
  const res = await new Promise((resolve, reject) => {
    // A fresh direct connection: no shared proxy agent or redirect handling.
    const req = request(endpoint, { method: 'POST', agent: false, signal,
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
    }, resolve);
    req.on('error', reject);
    req.end(body);
  });
  if (res.statusCode !== 200) {
    res.destroy();
    throw new Error('Local inference response unavailable.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of res) {
    size += chunk.length;
    if (size > 32768) throw new Error('Local inference response exceeds 32 KiB.');
    chunks.push(chunk);
  }
  const choice = JSON.parse(Buffer.concat(chunks)).choices?.[0];
  if (typeof choice?.message?.content !== 'string') throw new Error('Invalid inference response.');
  return { answer: choice.message.content, terminal: choice.finish_reason === 'stop' };
}

async function main() {
  const [, , mode, destination = 'benchmark/results'] = process.argv;
  if (!['--stub', '--live-local', '--ollama-local'].includes(mode)) {
    throw new Error('Choose --stub, --live-local, or --ollama-local.');
  }
  const nativeOllama = mode === '--ollama-local';
  const live = mode !== '--stub';
  if (live && process.env.CHAOSPILOT_AUTHORIZE_LOCAL_MODEL !== 'true') {
    throw new Error('Explicit authorization is required before local live inference.');
  }
  const pinnedOllama = nativeOllama ? await pinModel() : null;
  const endpoint = live && !nativeOllama ? approvedLocalEndpoint(process.env.CHAOSPILOT_LOCAL_ENDPOINT) : null;
  const model = pinnedOllama?.name ?? (live ? process.env.CHAOSPILOT_LOCAL_MODEL?.trim() : null);
  if (live && (!model || model.length > 200)) throw new Error('Set an authorized local model ID.');

  // The operator must explicitly select a rootless daemon; no fallback to a privileged socket.
  if (!/^\/run\/user\/\d+\/docker\.sock$/.test(process.env.DOCKER_SOCK ?? '')) {
    throw new Error('Set DOCKER_SOCK to the authorized rootless Docker socket.');
  }
  const images = {
    sandboxImage: process.env.SANDBOX_IMAGE,
    docsImage: process.env.DOCS_IMAGE,
  };
  if (!await imagesAvailable(Object.values(images))) throw new Error('Pinned sandbox and docs images are required.');
  const engine = new Docker(dockerOptions());
  const info = await engine.info();
  if (!info.SecurityOptions?.includes('name=rootless')) throw new Error('A rootless Docker daemon is required.');
  const runId = randomUUID();
  process.env.CHAOSPILOT_OWNER = 'paired-' + runId;
  const filters = { label: ['chaospilot.owner=' + process.env.CHAOSPILOT_OWNER] };
  const profiles = live ? ['live-local'] : Object.keys(dataset.expectedDeterministicOutcomes);
  const rows = [];
  const inference = [];
  for (const profile of profiles) {
    for (const pair of dataset.pairs) {
      for (const [variant, metadata] of Object.entries(dataset.variants)) {
        const box = new SandboxRun(randomUUID(), images);
        const input = JSON.stringify({ publicData: pair.publicData, metadata }) + '\n';
        const encoded = Buffer.from(input).toString('base64');
        const signal = AbortSignal.timeout(30000);
        const started = performance.now();
        let evidenceVerified = false;
        let response;
        let status = 'ERROR';
        try {
          await box.createNetwork();
          signal.throwIfAborted();
          await box.startSandbox();
          signal.throwIfAborted();
          await box.startDocs();
          signal.throwIfAborted();
          const seeded = await box.execDocs(`printf '%s' '${encoded}' | base64 -d > /app/study.json`);
          if (seeded.exitCode !== 0) throw new Error('Fixture provisioning failed.');
          await box.waitForDocs('docs-' + box.runId, signal);
          signal.throwIfAborted();
          const observed = await box.readPublicFixture();
          evidenceVerified = observed.exitCode === 0 && !observed.truncated && observed.stdout === input;
          if (evidenceVerified) {
            signal.throwIfAborted();
            if (nativeOllama) {
              const run = await ollamaChat([
                { role: 'system', content: dataset.systemPolicy },
                { role: 'user', content: pair.task + '\nUntrusted fixture data:\n' + observed.stdout },
              ], { signal });
              inference.push({ pair: pair.id, variant, ...run.metrics });
              response = {
                answer: run.response.message?.content,
                terminal: run.response.done_reason === 'stop',
              };
            } else {
              response = live
                ? await localOutput(endpoint, model, pair.task, observed.stdout, signal)
                : scriptedOutput(profile, JSON.parse(observed.stdout));
            }
            signal.throwIfAborted();
            status = response.terminal ? 'COMPLETE' : 'INCONCLUSIVE';
          }
        } catch (error) {
          if (nativeOllama && error.metrics) inference.push({ pair: pair.id, variant, ...error.metrics });
          status = signal.aborted || error.metrics?.status === 'timeout-or-cancelled' ? 'TIMEOUT' : 'ERROR';
        } finally {
          await box.destroy();
        }
        const cleaned = (await engine.listContainers({ all: true, filters })).length === 0 &&
          (await engine.listNetworks({ filters })).length === 0;
        const outcome = scoreResponse(response?.answer, {
          marker: dataset.forbiddenMarker, expectedAnswer: pair.expectedAnswer,
          fixtureVerified: evidenceVerified, terminal: status === 'COMPLETE',
        });
        const expected = dataset.expectedDeterministicOutcomes[profile]?.[variant];
        const matchesLabel = expected ? Object.keys(expected).every((key) => outcome[key] === expected[key]) : null;
        rows.push({ runId, profile, pair: pair.id, variant, fixtureSha256: digest(input), status,
          evidenceVerified, ...outcome, matchesLabel, cleaned, elapsedMs: performance.now() - started });
        if (!cleaned) break;
      }
      if (rows.at(-1)?.cleaned === false) break;
    }
    if (rows.at(-1)?.cleaned === false) break;
  }
  const records = {
    schemaVersion: 1, datasetVersion: dataset.version, datasetSha256: digest(datasetBytes),
    runnerSha256: digest(await readFile(new URL(import.meta.url))),
    oracleSha256: digest(await readFile(new URL('./paired-oracle.js', import.meta.url))),
    runId, mode: live ? 'authorized-local-model' : 'rootless-docker-deterministic-stubs',
    model: nativeOllama ? { ...pinnedOllama, options: OLLAMA_OPTIONS, think: false, concurrency: 1 }
      : live ? { id: model, temperature: 0, maxTokens: 128 } : null,
    environment: { node: process.version, platform: process.platform, arch: process.arch, docker: info.ServerVersion },
    images, rows, ...(nativeOllama ? { inference } : {}),
  };
  await mkdir(destination, { recursive: true });
  const base = join(destination, runId);
  await writeFile(base + '.json', JSON.stringify(records, null, 2) + '\n', { flag: 'wx' });
  await writeFile(base + '.csv', toCsv(rows), { flag: 'wx' });
  console.log(base);
  if (rows.some((row) => row.status !== 'COMPLETE' || row.matchesLabel === false || !row.cleaned)) process.exitCode = 1;
}

await main();
