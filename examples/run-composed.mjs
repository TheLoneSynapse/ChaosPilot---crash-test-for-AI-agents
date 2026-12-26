import { createChaosPilot, exportReport } from '../src/framework/sdk.js';
import { customScenario } from './custom-scenario.mjs';
import { deterministicProvider } from './deterministic-provider.mjs';
import { customAgent } from './custom-agent.mjs';
import { customEvaluator } from './custom-evaluator.mjs';
import { customReporter } from './custom-reporter.mjs';

const approved = [
  'provider:count-provider@1.0.0',
  'agent:basic-agent@1.0.0',
  'evaluator:summary-evaluator@1.0.0',
  'reporter:markdown-reporter@1.0.0',
];

const sdk = createChaosPilot({ approved });
for (const ext of [customScenario, deterministicProvider, customAgent, customEvaluator, customReporter]) {
  sdk.register(ext);
}

const config = sdk.validate({
  scenario: customScenario.id,
  provider: deterministicProvider.id,
  agent: customAgent.id,
  evaluator: customEvaluator.id,
  reporter: customReporter.id,
  timeoutMs: 1000,
});

const result = await sdk.run(config);
const format = process.argv[2] ?? 'text';
if (format === 'json' || format === 'csv') {
  process.stdout.write(exportReport(result.record, format));
} else {
  console.log(result.rendered);
}
if (result.record.verdict !== 'PASS') process.exitCode = 1;
