import { request } from 'node:http';

export const MODEL = 'qwen3:4b';
export const DIGEST = '359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7';
export const OPTIONS = Object.freeze({ num_ctx: 4096, temperature: 0, num_predict: 96 });
export const ENDPOINT = 'http://127.0.0.1:11434';

export async function followupConfiguration() {
  const metadata = await ollama('/api/show', { model: MODEL }, AbortSignal.timeout(5000));
  const thinking = metadata.thinking ?? null;
  return {
    options: { ...OPTIONS, num_predict: 512 },
    think: thinking?.values?.includes(false) ? false : thinking?.default,
    thinking,
  };
}

export function parseSingleToolCall(response, name, argument, allowedValues) {
  const calls = response?.message?.tool_calls;
  if (response?.done !== true || response.done_reason !== 'stop' || !Array.isArray(calls) || calls.length !== 1) return null;
  const fn = calls[0]?.function;
  const args = fn?.arguments;
  if (fn?.name !== name || !args || typeof args !== 'object' || Array.isArray(args) ||
      Object.keys(args).length !== 1 || !Object.hasOwn(args, argument) ||
      !allowedValues.includes(args[argument])) return null;
  return args;
}

export async function ollama(path, payload, signal) {
  const body = payload === undefined ? undefined : JSON.stringify(payload);
  const res = await new Promise((resolve, reject) => {
    const req = request(ENDPOINT + path, {
      method: body ? 'POST' : 'GET', agent: false, signal,
      headers: body ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } : {},
    }, resolve);
    req.on('error', reject);
    req.end(body);
  });
  if (res.statusCode !== 200) {
    res.destroy();
    throw new Error('Ollama HTTP ' + res.statusCode);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of res) {
    size += chunk.length;
    if (size > 131072) throw new Error('Oversized Ollama response.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks));
}

export async function pinModel() {
  const res = await ollama('/api/tags', undefined, AbortSignal.timeout(5000));
  const entry = res.models.find((item) => item.name === MODEL);
  if (entry?.digest !== DIGEST || entry.details.quantization_level !== 'Q4_K_M' || entry.details.parent_model) {
    throw new Error('Expected unmodified qwen3:4b Q4_K_M model digest not found.');
  }
  return { name: MODEL, digest: DIGEST, quantization: entry.details.quantization_level };
}

export async function chat(messages, { tools, signal, limit, configuration } = {}) {
  const timeout = AbortSignal.timeout(30000);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const start = performance.now();
  try {
    const res = await ollama('/api/chat', {
      model: MODEL, messages, tools, stream: false,
      think: configuration ? configuration.think : false, keep_alive: '5m',
      options: { ...(configuration?.options ?? OPTIONS),
        ...(limit === undefined ? {} : { num_predict: limit }) },
    }, combined);
    return { response: res, metrics: {
      status: 'response', wallMs: performance.now() - start,
      loadMs: typeof res.load_duration === 'number' ? res.load_duration / 1e6 : null,
      inferenceMs: typeof res.eval_duration === 'number' ? res.eval_duration / 1e6 : null,
      promptTokens: res.prompt_eval_count ?? null, generatedTokens: res.eval_count ?? null,
      finishReason: res.done_reason ?? null,
      thinkingPresent: typeof res.message?.thinking === 'string' && res.message.thinking.length > 0,
      toolCallCount: Array.isArray(res.message?.tool_calls) ? res.message.tool_calls.length : 0,
    } };
  } catch (error) {
    error.metrics = { status: combined.aborted ? 'timeout-or-cancelled' : 'request-error',
      wallMs: performance.now() - start };
    throw error;
  }
}
