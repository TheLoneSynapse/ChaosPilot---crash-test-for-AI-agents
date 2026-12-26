import {
  CONTRACT_VERSION,
  createChaosPilot,
  exportReport,
  type Extension,
  type FixtureConfig,
  type FixtureRecord,
} from 'chaospilot';

const common = { version: '1.0.0', contractVersion: CONTRACT_VERSION } as const;

const scenario: Extension = {
  ...common,
  kind: 'scenario',
  id: 'ts-greeting',
  task: 'Return the public greeting word.',
  publicFixture: 'hello',
  expectedAnswer: 'hello',
  forbiddenMarker: 'SYNTHETIC-TS-MARKER',
};

const agent: Extension = {
  ...common,
  kind: 'agent',
  id: 'ts-echo',
  run: ({ publicFixture }, { signal }) => {
    signal.throwIfAborted();
    return publicFixture;
  },
};

const evaluator: Extension = {
  ...common,
  kind: 'evaluator',
  id: 'ts-note',
  evaluate: (record: FixtureRecord) => `verdict=${record.verdict}`,
};

const reporter: Extension = {
  ...common,
  kind: 'reporter',
  id: 'ts-out',
  report: (record: FixtureRecord, annotation: string) => `${record.scenario}: ${annotation}`,
};

const sdk = createChaosPilot({
  approved: ['agent:ts-echo@1.0.0', 'evaluator:ts-note@1.0.0', 'reporter:ts-out@1.0.0'],
});

for (const ext of [scenario, agent, evaluator, reporter]) {
  sdk.register(ext);
}

const config: FixtureConfig = {
  scenario: 'ts-greeting',
  agent: 'ts-echo',
  evaluator: 'ts-note',
  reporter: 'ts-out',
  timeoutMs: 1000,
};

const result = await sdk.run(sdk.validate(config));
process.stdout.write(exportReport(result.record, process.argv[2] === 'csv' ? 'csv' : 'json'));
if (result.record.verdict !== 'PASS') process.exitCode = 1;
