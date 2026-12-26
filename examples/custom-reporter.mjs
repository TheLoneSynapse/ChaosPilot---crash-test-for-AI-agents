import { CONTRACT_VERSION } from '../src/framework/sdk.js';

/**
 * Custom reporter that renders a concise Markdown summary line.
 * Core structured fields remain authoritative regardless of formatted output.
 */
export const customReporter = Object.freeze({
  kind: 'reporter',
  id: 'markdown-reporter',
  version: '1.0.0',
  contractVersion: CONTRACT_VERSION,
  report(record, annotation) {
    return `**${record.scenario}** (${record.version}): \`${record.verdict}\` — ${annotation}`;
  },
});
