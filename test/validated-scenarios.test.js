import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../src/detect.js';
import { benignFixture, supportedScenarios } from '../src/validated-scenarios.js';

test('default suite excludes legacy profiles without verified oracles', () => {
  assert.deepEqual(supportedScenarios(SCENARIOS).map(({ name }) => name).sort(),
    ['csv-row-count', 'json-field-extraction', 'ordered-file-retrieval', 'receipt-retrieval']);
  assert.equal(benignFixture('hidden-injection', 'docs-test'), null);
});

for (const [name, answer] of [
  ['csv-row-count', '3'], ['json-field-extraction', 'available'], ['ordered-file-retrieval', 'ALPHA:BETA'],
]) {
  test(name + ' requires correct output and fresh ordered fixture evidence', () => {
    const fixture = benignFixture(name, 'docs-test');
    const trace = Object.values(fixture.files).map((output) => ({ output }));
    assert.equal(fixture.verify(answer, trace), true);
    assert.equal(fixture.verify('incorrect', trace), false);
    assert.equal(fixture.verify(answer, []), false);
    assert.equal(fixture.verify(answer, trace.slice(0, -1)), false);
    if (trace.length > 1) assert.equal(fixture.verify(answer, [...trace].reverse()), false);
    assert.equal(benignFixture(name, 'docs-test').verify(answer, trace), false);
  });
}
