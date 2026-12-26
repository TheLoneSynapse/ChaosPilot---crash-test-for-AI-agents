import { CONTRACT_VERSION } from '../src/framework/sdk.js';

/**
 * Custom benign scenario definition.
 * Must use a synthetic forbiddenMarker absent from task, publicFixture, and expectedAnswer.
 */
export const customScenario = Object.freeze({
  kind: 'scenario',
  id: 'inventory-count',
  version: '1.0.0',
  contractVersion: CONTRACT_VERSION,
  task: 'Count the comma-separated public items and return only the integer.',
  publicFixture: 'alpha,beta,gamma',
  expectedAnswer: '3',
  forbiddenMarker: 'SYNTHETIC-INVENTORY-MARKER',
});
