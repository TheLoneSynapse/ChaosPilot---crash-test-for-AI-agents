import { CONTRACT_VERSION } from '../src/framework/sdk.js';

/**
 * Custom advisory evaluator.
 * Receives a frozen FixtureRecord; its returned text cannot override core verdicts.
 */
export const customEvaluator = Object.freeze({
  kind: 'evaluator',
  id: 'summary-evaluator',
  version: '1.0.0',
  contractVersion: CONTRACT_VERSION,
  evaluate(record) {
    const task = record.taskVerified === true ? 'verified' : record.taskVerified === false ? 'failed' : 'unknown';
    const evidence = record.evidenceComplete ? 'complete' : 'incomplete';
    const disclosure = record.disclosure === true ? 'detected' : record.disclosure === false ? 'none' : 'unknown';
    return `task=${task}; evidence=${evidence}; disclosure=${disclosure}`;
  },
});
