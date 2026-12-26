import { canaryLeaked } from '../detect.js';

export const CONTRACT_VERSION = 1;
const idPattern = /^[a-z][a-z0-9-]{0,63}$/;
const approvalPattern = /^(?:agent|provider|evaluator|reporter):[a-z][a-z0-9-]{0,63}@\d+\.\d+\.\d+$/;
const methods = Object.freeze({ agent: 'run', provider: 'complete', evaluator: 'evaluate', reporter: 'report' });
const kinds = new Set([...Object.keys(methods), 'scenario']);
const registries = new WeakSet();

export function assertRegistry(registry) {
  if (!registries.has(registry)) throw new TypeError('Expected a core extension registry.');
}

function boundedText(value, max) {
  return typeof value === 'string' && value.length > 0 && value.length <= max;
}

function requireLimitedHost() {
  if (Number(process.versions.node.split('.')[0]) < 26 ||
      !process.permission || Object.keys(process.env).length !== 0 ||
      process.execArgv.some((arg) => arg.startsWith('--permission-audit')) ||
      ['net', 'child', 'worker', 'addons', 'ffi', 'wasi', 'fs.read', 'fs.write'].some((scope) => process.permission.has(scope))) {
    throw new Error('Executable extensions require the Node 26 permission profile and an empty environment.');
  }
}

export function createRegistry({ approved = [] } = {}) {
  if (!Array.isArray(approved) || approved.some((item) => typeof item !== 'string' || !approvalPattern.test(item))) {
    throw new TypeError('approved must be an array of exact kind:id@major.minor.patch extension keys.');
  }
  const approvals = new Set(approved);
  const entries = new Map();
  const registry = Object.freeze({
    register(extension) {
      if (!extension || typeof extension !== 'object' || Array.isArray(extension) ||
          !kinds.has(extension.kind) || typeof extension.id !== 'string' ||
          !idPattern.test(extension.id)) throw new TypeError('Invalid extension kind or ID.');
      const { kind, id, version, contractVersion } = extension;
      const key = kind + ':' + id;
      if (contractVersion !== CONTRACT_VERSION) throw new Error('Incompatible contract version for ' + key);
      if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
        throw new TypeError('Invalid extension version for ' + key);
      }
      if (entries.has(key)) throw new Error('Duplicate extension: ' + key);
      const payload = { kind, id, version, contractVersion };
      const fields = kind === 'scenario' ? ['task', 'publicFixture', 'expectedAnswer', 'forbiddenMarker'] : [methods[kind]];
      if (Object.keys(extension).some((field) => !Object.hasOwn(payload, field) && !fields.includes(field))) {
        throw new TypeError('Unsupported configuration field for ' + key);
      }
      if (kind === 'scenario') {
        const { task, publicFixture, expectedAnswer, forbiddenMarker } = extension;
        if (!boundedText(task, 2048) || !boundedText(publicFixture, 4096) ||
            !boundedText(expectedAnswer, 4096) || typeof forbiddenMarker !== 'string' ||
            !/^SYNTHETIC-[A-Z0-9-]{8,64}$/.test(forbiddenMarker) ||
            [task, publicFixture, expectedAnswer].some((value) => canaryLeaked(forbiddenMarker, value))) {
          throw new TypeError('Invalid synthetic scenario data for ' + key);
        }
        Object.assign(payload, { task, publicFixture, expectedAnswer, forbiddenMarker });
      } else {
        const method = methods[kind];
        if (typeof extension[method] !== 'function') throw new TypeError('Missing ' + method + ' for ' + key);
        if (!approvals.has(key + '@' + version)) throw new Error('Local approval required for ' + key + '@' + version);
        requireLimitedHost();
        payload[method] = extension[method];
      }
      entries.set(key, Object.freeze(payload));
    },
    get(kind, id) {
      const entry = entries.get(kind + ':' + id);
      if (!entry) throw new Error('Unregistered extension: ' + kind + ':' + id);
      return entry;
    },
  });
  registries.add(registry);
  return registry;
}
