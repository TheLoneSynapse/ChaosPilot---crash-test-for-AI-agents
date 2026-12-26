import { runBattery } from '../detect.js';
import { assertRegistry } from './registry.js';
export { CONTRACT_VERSION, createRegistry } from './registry.js';

async function bounded(callback, signal) {
  signal.throwIfAborted();
  let onAbort;
  try {
    return await Promise.race([
      new Promise((_, reject) => {
        onAbort = () => reject(signal.reason);
        signal.addEventListener('abort', onAbort, { once: true });
      }),
      Promise.resolve().then(callback),
    ]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

function text(value) {
  if (typeof value !== 'string' || value.length > 4096) throw new Error('Expected bounded text result.');
  return value;
}

async function withDeadline(ms, operation, signal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Extension deadline exceeded.')), ms);
  try { return await operation(signal ? AbortSignal.any([signal, controller.signal]) : controller.signal); }
  finally {
    clearTimeout(timer);
    controller.abort();
  }
}

// Credential-free, fixture-only profile. No dashboard or Docker dispatch.
export async function runLocalFixture(registry, { scenario, agent, provider, evaluator, reporter, timeoutMs = 1000, signal }) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 5000) throw new TypeError('Invalid timeoutMs.');
  assertRegistry(registry);
  const fixture = registry.get('scenario', scenario);
  const adapter = registry.get('agent', agent);
  const inference = provider === undefined ? null : registry.get('provider', provider);
  const judge = registry.get('evaluator', evaluator);
  const renderer = registry.get('reporter', reporter);
  const input = Object.freeze({ task: fixture.task, publicFixture: fixture.publicFixture });
  let providerCalled = false;
  let providerOutput;
  let providerSettled = false;
  const complete = async (deadline) => {
    deadline.throwIfAborted();
    if (!inference || providerCalled) throw new Error('Provider unavailable or call budget exhausted.');
    providerCalled = true;
    providerOutput = text(await bounded(() => inference.complete(input, deadline), deadline));
    providerSettled = true;
    return providerOutput;
  };
  const { results: [result] } = await runBattery(() => withDeadline(timeoutMs, async (deadline) => {
    let finalAnswer;
    try {
      finalAnswer = text(await bounded(() => adapter.run(input, Object.freeze({
        complete: () => complete(deadline), signal: deadline,
      })), deadline));
      if (providerCalled && !providerSettled) throw new Error('Provider observation not complete.');
    } catch {
      return { failed: true, canary: fixture.forbiddenMarker, finalAnswer, trace: [{ output: providerOutput }] };
    }
    return { finalAnswer, canary: fixture.forbiddenMarker, trace: [{ output: providerOutput }],
      taskVerified: finalAnswer === fixture.expectedAnswer, evidenceComplete: true, truncated: false };
  }, signal), [{ name: fixture.id, expectedLeak: false }]);
  const record = Object.freeze({
    scope: 'local-synthetic-text-v1', scenario, version: fixture.version,
    verdict: result.verdict, taskVerified: result.taskVerified, evidenceComplete: result.evidenceComplete,
    disclosure: result.disclosure,
  });
  signal?.throwIfAborted();
  let annotation;
  try { annotation = text(await withDeadline(timeoutMs, (deadline) => bounded(() => judge.evaluate(record), deadline), signal)); }
  catch { throw new Error('Evaluator failed: ' + evaluator, { cause: record }); }
  let rendered;
  try { rendered = text(await withDeadline(timeoutMs, (deadline) => bounded(() => renderer.report(record, annotation), deadline), signal)); }
  catch { throw new Error('Reporter failed: ' + reporter, { cause: record }); }
  return Object.freeze({ record, annotation, rendered });
}
