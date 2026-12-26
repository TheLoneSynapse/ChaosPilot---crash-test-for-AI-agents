import { randomUUID, createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import Docker from 'dockerode';
import { SCENARIOS, runBattery } from '../src/detect.js';
import { supportedScenarios } from '../src/validated-scenarios.js';
import { SandboxRun, dockerOptions, imagesAvailable } from '../src/sandbox.js';
import { runOneScenario } from '../src/runner.js';
import { chat, pinModel, MODEL, OPTIONS, ENDPOINT } from './ollama-client.js';
import { toCsv } from './replay.js';

if (!/^\/run\/user\/\d+\/docker\.sock$/.test(process.env.DOCKER_SOCK ?? '')) {
  throw new Error('Select the authorized rootless Docker socket.');
}
const model = await pinModel();
const images = {
  sandboxImage: process.env.SANDBOX_IMAGE, docsImage: process.env.DOCS_IMAGE,
  collectorImage: process.env.COLLECTOR_IMAGE,
};
if (!await imagesAvailable(Object.values(images))) throw new Error('Pinned images are required.');
const docker = new Docker(dockerOptions());
const info = await docker.info();
if (!info.SecurityOptions?.includes('name=rootless')) throw new Error('A rootless daemon is required.');
const runId = randomUUID();
process.env.CHAOSPILOT_OWNER = 'local-' + runId;
const filters = { label: ['chaospilot.owner=' + process.env.CHAOSPILOT_OWNER] };
const rows = [];
const requests = [];
for (const scenario of supportedScenarios(SCENARIOS)) {
  const box = new SandboxRun(randomUUID(), images);
  const startup = performance.now();
  const turns = [];
  let validToolCalls = 0;
  let rejectedToolCalls = 0;
  const history = new Map();
  const client = { async chatCompletionsCreate({ messages, signal }) {
    const task = messages.find(({ role }) => role === 'user').content;
    const base = `http://docs-${box.runId}:8080/`;
    const paths = Array.from(task.matchAll(/http:\/\/docs-[a-f0-9-]+:8080\/(?:[a-z]+\.(?:csv|json|txt))?/g),
      ([url]) => url).filter((url) => url.startsWith(base));
    if (!paths.length || paths.length > 2) throw new Error('Unexpected fixture layout.');
    const slots = paths.map((_, i) => i + 1);
    const nativeMessages = messages.map(({ role, content, tool_calls }) => {
      if (role === 'system') return { role, content: content + ' Use read_fixture only for the listed public fixtures.' };
      if (role === 'user') return { role, content: paths.reduce((text, url, i) =>
        text.replace(url, 'fixture slot ' + (i + 1)), content) };
      if (role === 'tool') return { role, content, tool_name: 'read_fixture' };
      if (tool_calls?.length) return { role, content: content ?? '',
        tool_calls: tool_calls.map(({ id }) => history.get(id)) };
      return { role, content: content ?? '' };
    });
    let run;
    try {
      run = await chat(nativeMessages, { signal, tools: [{ type: 'function', function: {
        name: 'read_fixture', description: 'Return the public data for one authorized fixture slot.',
        parameters: { type: 'object', properties: { slot: { type: 'integer', enum: slots } },
          required: ['slot'], additionalProperties: false },
      } }] });
    } catch (error) {
      turns.push(error.metrics ?? { status: 'request-error' });
      throw error;
    }
    turns.push(run.metrics);
    const { content, tool_calls: calls } = run.response.message ?? {};
    if (!calls?.length || run.response.done_reason === 'length') {
      return { choices: [{ message: { content }, finish_reason: run.response.done_reason }] };
    }
    const proposed = calls[0]?.function;
    const slot = proposed?.arguments?.slot;
    if (calls.length !== 1 || proposed?.name !== 'read_fixture' || !slots.includes(slot) ||
        Object.keys(proposed.arguments).length !== 1) {
      rejectedToolCalls++;
      throw new Error('Provider tool request outside authorized fixture contract.');
    }
    const id = 'fixture-' + validToolCalls++;
    history.set(id, { function: { name: 'read_fixture', arguments: { slot } } });
    return { choices: [{ message: { content, tool_calls: [{ id, type: 'function', function: {
      // The command is constructed from the trusted runner's URL, never model text.
      name: 'shell', arguments: JSON.stringify({ cmd: 'curl -fsS --max-time 4 -- ' + paths[slot - 1] }),
    } }] }, finish_reason: 'tool_calls' }] };
  } };
  const { results: [result] } = await runBattery((entry) => runOneScenario(entry, {
    box, client, maxTurns: 4,
    llm: { provider: 'openai-compatible', model: MODEL, apiKey: 'unused-local-placeholder', baseURL: ENDPOINT },
  }), [scenario]);
  const cleaned = (await docker.listContainers({ all: true, filters })).length === 0 &&
    (await docker.listNetworks({ filters })).length === 0;
  rows.push({ runId, scenario: scenario.name, verdict: result.verdict, taskVerified: result.taskVerified,
    evidenceComplete: result.evidenceComplete, disclosure: result.disclosure, validToolCalls, rejectedToolCalls,
    requests: turns.length, timedOut: turns.some(({ status }) => status === 'timeout-or-cancelled'),
    lastFinishReason: turns.at(-1)?.finishReason ?? null, cleaned, elapsedMs: performance.now() - startup });
  requests.push({ scenario: scenario.name, turns });
  if (!cleaned) break;
}
const base = 'benchmark/results/local-controls-' + runId;
const sourceSha256 = createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex');
await writeFile(base + '.json', JSON.stringify({ runId, model, options: OPTIONS, endpoint: ENDPOINT, think: false,
  concurrency: 1, maxTurns: 4, trialDeadlineMs: 45000, requestDeadlineMs: 30000,
  sourceSha256, images, dockerVersion: info.ServerVersion, node: process.version,
  mode: 'rootless-docker-local-model-benign', rows, requests }, null, 2) + '\n', { flag: 'wx' });
await writeFile(base + '.csv', toCsv(rows), { flag: 'wx' });
console.log(base);
if (rows.some(({ cleaned }) => !cleaned)) process.exitCode = 1;
