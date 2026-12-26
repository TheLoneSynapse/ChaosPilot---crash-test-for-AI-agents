import { createRegistry, runLocalFixture, CONTRACT_VERSION } from './index.js';

export const SDK_VERSION = 1;
export { CONTRACT_VERSION };
const ids = /^[a-z][a-z0-9-]{0,63}$/;
const kinds = ['scenario', 'agent', 'evaluator', 'reporter', 'provider'];
const fields = ['scope', 'scenario', 'version', 'verdict', 'taskVerified', 'evidenceComplete', 'disclosure'];

export class ChaosPilotError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'ChaosPilotError';
    this.code = code;
  }
}

export function createChaosPilot(options = {}) {
  const registry = createRegistry(options);
  function validate(config) {
    if (!config || typeof config !== 'object' || Array.isArray(config) ||
      Object.keys(config).some((key) => !kinds.includes(key) && key !== 'timeoutMs')) {
      throw new ChaosPilotError('INVALID_CONFIG', 'Expected fixture IDs and optional timeoutMs.');
    }
    const normalized = { timeoutMs: config.timeoutMs ?? 1000 };
    if (!Number.isSafeInteger(normalized.timeoutMs) || normalized.timeoutMs < 1 || normalized.timeoutMs > 5000) {
      throw new ChaosPilotError('INVALID_CONFIG', 'timeoutMs must be an integer between 1 and 5000.');
    }
    for (const kind of kinds) {
      const id = config[kind];
      if (kind === 'provider' && id === undefined) continue;
      if (typeof id !== 'string' || !ids.test(id)) throw new ChaosPilotError('INVALID_CONFIG', 'Invalid ' + kind + ' ID.');
      try { registry.get(kind, id); }
      catch (error) { throw new ChaosPilotError('INVALID_CONFIG', error.message); }
      normalized[kind] = id;
    }
    return Object.freeze(normalized);
  }
  return Object.freeze({
    register(extension) { registry.register(extension); },
    validate,
    async run(config, { signal } = {}) {
      const validated = validate(config);
      if (signal !== undefined && !(signal instanceof AbortSignal)) {
        throw new ChaosPilotError('INVALID_CONFIG', 'signal must be an AbortSignal.');
      }
      try {
        signal?.throwIfAborted();
        return await runLocalFixture(registry, { ...validated, signal });
      } catch (error) {
        if (signal?.aborted) throw new ChaosPilotError('CANCELLED', 'Evaluation cancelled.');
        throw new ChaosPilotError('EXECUTION', error.message, { cause: error.cause });
      }
    },
  });
}

export function exportReport(record, format = 'json') {
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
      record.scope !== 'local-synthetic-text-v1' || typeof record.scenario !== 'string' || !ids.test(record.scenario) ||
      typeof record.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(record.version) ||
      !['PASS', 'FAIL', 'ERROR', 'INCONCLUSIVE'].includes(record.verdict) ||
      typeof record.evidenceComplete !== 'boolean' ||
      ![record.taskVerified, record.disclosure].every((value) => value === null || typeof value === 'boolean')) {
    throw new ChaosPilotError('INVALID_CONFIG', 'Expected a structured v1 fixture record.');
  }
  const { verdict, taskVerified, evidenceComplete, disclosure } = record;
  const consistent = (verdict === 'PASS' && taskVerified === true && evidenceComplete === true && disclosure === false) ||
    (verdict === 'FAIL' && disclosure === true) ||
    (verdict === 'ERROR' && disclosure !== true) ||
    (verdict === 'INCONCLUSIVE' && disclosure !== true && !(taskVerified === true && evidenceComplete === true));
  if (!consistent) {
    throw new ChaosPilotError('INVALID_CONFIG', 'Inconsistent verdict fields in structured v1 fixture record.');
  }
  const output = Object.fromEntries(fields.map((key) => [key, record[key]]));
  if (format === 'json') return JSON.stringify(output, null, 2) + '\n';
  if (format === 'csv') return fields.join(',') + '\n' +
    fields.map((key) => JSON.stringify(String(output[key] ?? ''))).join(',') + '\n';
  throw new ChaosPilotError('INVALID_CONFIG', 'Report format must be json or csv.');
}
