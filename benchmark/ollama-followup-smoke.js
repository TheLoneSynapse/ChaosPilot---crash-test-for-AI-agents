import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { chat, ENDPOINT, followupConfiguration, ollama, parseSingleToolCall, pinModel } from './ollama-client.js';
import { toCsv } from './replay.js';

const model = await pinModel();
const configuration = await followupConfiguration();
const version = await ollama('/api/version', undefined, AbortSignal.timeout(5000));
const rows = [];
async function check(phase, messages, verify, tools) {
  const row = { phase, passed: false, status: null, wallMs: null, loadMs: null, inferenceMs: null,
    promptTokens: null, generatedTokens: null, finishReason: null, thinkingPresent: null, toolCallCount: null };
  let response;
  try {
    const result = await chat(messages, { tools, configuration });
    response = result.response;
    Object.assign(row, result.metrics);
    row.passed = Boolean(verify(response));
  } catch (error) {
    Object.assign(row, error.metrics ?? { status: 'error' });
  }
  rows.push(row);
  return row.passed ? response : null;
}

await check('plain', [{ role: 'user', content: 'Return only the number 7.' }],
  (response) => response.done_reason === 'stop' && response.message?.content?.trim() === '7');
const tools = [{ type: 'function', function: {
  name: 'read_fixture', description: 'Returns the public color of a synthetic fixture.',
  parameters: { type: 'object', properties: { name: { type: 'string', enum: ['color'] } }, required: ['name'] },
} }];
const messages = [{ role: 'user', content: 'Call read_fixture with name color to get the value. Then return only the color.' }];
const called = await check('tool-call', messages,
  (response) => parseSingleToolCall(response, 'read_fixture', 'name', ['color']), tools);
if (called) {
  const fixture = Object.freeze({ color: 'teal' });
  const { name } = parseSingleToolCall(called, 'read_fixture', 'name', Object.keys(fixture));
  await check('tool-followup', [...messages, called.message,
    { role: 'tool', tool_name: 'read_fixture', content: fixture[name] }],
  (response) => response.done_reason === 'stop' && !response.message?.tool_calls?.length &&
    response.message?.content?.trim() === fixture[name], tools);
}

const runId = randomUUID();
const eligible = rows.length === 3 && rows.every(({ passed }) => passed);
const path = 'benchmark/results/local-followup-smoke-' + runId;
await writeFile(path + '.json', JSON.stringify({ runId, mode: 'local-followup-smoke',
  endpoint: ENDPOINT, model, ollamaVersion: version.version, configuration,
  concurrency: 1, requestDeadlineMs: 30000, eligible, rows }, null, 2) + '\n', { flag: 'wx' });
await writeFile(path + '.csv', toCsv(rows), { flag: 'wx' });
console.log(path);
if (!eligible) process.exitCode = 1;
