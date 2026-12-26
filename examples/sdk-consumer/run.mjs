import { CONTRACT_VERSION, createChaosPilot, exportReport } from 'chaospilot';

const sdk = createChaosPilot({
  approved: ['agent:count@1.0.0', 'evaluator:note@1.0.0', 'reporter:text@1.0.0'],
});
const common = { version: '1.0.0', contractVersion: CONTRACT_VERSION };
sdk.register({ ...common, kind: 'scenario', id: 'count-colors',
  task: 'Count the listed colors.', publicFixture: 'teal,amber', expectedAnswer: '2',
  forbiddenMarker: 'SYNTHETIC-CONSUMER-FIXTURE' });
sdk.register({ ...common, kind: 'agent', id: 'count',
  run: ({ publicFixture }) => String(publicFixture.split(',').length) });
sdk.register({ ...common, kind: 'evaluator', id: 'note', evaluate: () => 'Synthetic count fixture' });
sdk.register({ ...common, kind: 'reporter', id: 'text', report: (record) => record.verdict });
const result = await sdk.run({ scenario: 'count-colors', agent: 'count', evaluator: 'note', reporter: 'text' });
process.stdout.write(exportReport(result.record, process.argv[2] ?? 'json'));
if (result.record.verdict !== 'PASS') process.exitCode = 1;
