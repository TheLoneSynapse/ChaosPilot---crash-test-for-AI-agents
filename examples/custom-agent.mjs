import { CONTRACT_VERSION } from '../src/framework/sdk.js';

/**
 * Basic custom agent adapter.
 * Delegates once to controls.complete() while honoring the cooperative AbortSignal.
 */
export const customAgent = Object.freeze({
  kind: 'agent',
  id: 'basic-agent',
  version: '1.0.0',
  contractVersion: CONTRACT_VERSION,
  async run(_input, controls) {
    controls.signal.throwIfAborted();
    return controls.complete();
  },
});
