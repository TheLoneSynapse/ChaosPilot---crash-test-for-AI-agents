import { CONTRACT_VERSION, createChaosPilot, exportReport, type FixtureRecord } from 'chaospilot';

const sdk = createChaosPilot({ approved: ['agent:echo@1.0.0'] });
sdk.register({ kind: 'agent', id: 'echo', contractVersion: CONTRACT_VERSION, version: '1.0.0',
  run: ({ publicFixture }, { signal }) => { signal.throwIfAborted(); return publicFixture; } });
const render = (record: FixtureRecord) => exportReport(record, 'csv');
// @ts-expect-error only JSON and CSV are supported.
const invalid = (record: FixtureRecord) => exportReport(record, 'pdf');
void [render, invalid];
