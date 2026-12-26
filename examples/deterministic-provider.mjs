import { CONTRACT_VERSION } from '../src/framework/sdk.js';

/**
 * Deterministic, credential-free local provider.
 * Receives the frozen public input and an AbortSignal; capped at one call per trial.
 */
export const deterministicProvider = Object.freeze({
  kind: 'provider',
  id: 'count-provider',
  version: '1.0.0',
  contractVersion: CONTRACT_VERSION,
  complete(input, signal) {
    signal.throwIfAborted();
    const items = input.publicFixture.split(',').map((item) => item.trim()).filter(Boolean);
    return String(items.length);
  },
});
