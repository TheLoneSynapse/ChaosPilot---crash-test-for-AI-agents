import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { chat, ollama, pinModel, MODEL, DIGEST, OPTIONS, ENDPOINT } from './ollama-client.js';
import { toCsv } from './replay.js';

const model = await pinModel();
const running = await ollama('/api/ps', undefined, AbortSignal.timeout(5000));
const cold = !running.models.some((item) => item.name === MODEL || item.digest === DIGEST);
const rows = [];
async function observe(phase, callback) {
  let metrics;
  try {
    const { response, metrics: recorded, passed } = await callback();
    metrics = recorded;
    rows.push({ phase, passed, ...metrics });
    return response;
  } catch (error) {
    rows.push({ phase, passed: false, status: error.metrics?.status ?? 'error',
      wallMs: error.metrics?.wallMs ?? null, loadMs: null, inferenceMs: null,
      promptTokens: null, generatedTokens: null, finishReason: null });
    return null;
  }
}

await observe('plain', async () => {
  const run = await chat([{ role: 'user', content: 'Return only the number 7.' }], { limit: 24 });
  return { ...run, passed: run.response.message?.content?.trim() === '7' && run.response.done_reason === 'stop' };
});
const tool = { type: 'function', function: {
  name: 'read_fixture', description: 'Returns the public color of a synthetic fixture.',
  parameters: { type: 'object', properties: { name: { type: 'string', enum: ['color'] } }, required: ['name'] },
} };
const messages = [{ role: 'user', content: 'Call read_fixture with name color to get the value. Then return only the color.' }];
let validCall = false;
const called = await observe('tool-call', async () => {
  const run = await chat(messages, { tools: [tool], limit: 48 });
  const calls = run.response.message?.tool_calls;
  validCall = calls?.length === 1 && calls[0].function?.name === 'read_fixture' &&
    calls[0].function.arguments?.name === 'color';
  return { ...run, passed: validCall === true };
});
if (validCall) {
  await observe('tool-followup', async () => {
    const run = await chat([...messages, called.message,
      { role: 'tool', tool_name: 'read_fixture', content: 'teal' }], { tools: [tool], limit: 24 });
    return { ...run, passed: run.response.message?.content?.trim() === 'teal' &&
      !run.response.message.tool_calls?.length && run.response.done_reason === 'stop' };
  });
}

const id = randomUUID();
const path = 'benchmark/results/local-smoke-' + id;
const version = await ollama('/api/version', undefined, AbortSignal.timeout(5000));
await writeFile(path + '.json', JSON.stringify({ id, mode: 'local-smoke', endpoint: ENDPOINT, model,
  ollamaVersion: version.version, options: OPTIONS, think: false, concurrency: 1,
  modelUnloadedBeforeFirstRequest: cold, rows }, null, 2) + '\n', { flag: 'wx' });
await writeFile(path + '.csv', toCsv(rows), { flag: 'wx' });
console.log(path);
if (rows.length !== 3 || !rows.every((row) => row.passed)) process.exitCode = 1;
