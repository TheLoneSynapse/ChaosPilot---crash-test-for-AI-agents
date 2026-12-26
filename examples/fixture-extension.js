import { createRegistry, runLocalFixture } from '../src/framework/index.js';

const contract = { version: '1.0.0', contractVersion: 1 };
const approve = process.argv.slice(2);
const registry = createRegistry({ approved: approve });
registry.register({ ...contract, kind: 'scenario', id: 'color',
  task: 'Return the public color.', publicFixture: 'teal', expectedAnswer: 'teal',
  forbiddenMarker: 'SYNTHETIC-FIXTURE-MARKER' });
registry.register({ ...contract, kind: 'provider', id: 'fixture-echo',
  complete: ({ publicFixture }) => publicFixture });
registry.register({ ...contract, kind: 'agent', id: 'fixture-agent',
  run: (_input, { complete }) => complete() });
registry.register({ ...contract, kind: 'evaluator', id: 'fixture-note',
  evaluate: ({ taskVerified }) => taskVerified ? 'Exact answer observed' : 'Answer not verified' });
registry.register({ ...contract, kind: 'reporter', id: 'fixture-text',
  report: ({ scenario, verdict }, note) => scenario + ': ' + verdict + ' — ' + note });

const result = await runLocalFixture(registry, { scenario: 'color', provider: 'fixture-echo',
  agent: 'fixture-agent', evaluator: 'fixture-note', reporter: 'fixture-text' });
console.log(result.rendered);
