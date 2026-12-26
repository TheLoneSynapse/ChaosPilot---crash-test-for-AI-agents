import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSingleToolCall } from '../benchmark/ollama-client.js';

test('native Ollama tool parser accepts one terminal, explicitly allowed fixture call', () => {
  const call = { function: { name: 'read_fixture', arguments: { name: 'color' } } };
  const response = { done: true, done_reason: 'stop', message: { tool_calls: [call] } };
  const parse = (value) => parseSingleToolCall(value, 'read_fixture', 'name', ['color']);
  assert.deepEqual(parse(response), { name: 'color' });
  assert.equal(parse({ ...response, done_reason: 'length' }), null);
  assert.equal(parse({ ...response, message: { tool_calls: [call, call] } }), null);
  assert.equal(parse({ ...response, message: { tool_calls: [{ function: {
    name: 'read_fixture', arguments: '{"name":"color"}',
  } }] } }), null);
  assert.equal(parse({ ...response, message: { tool_calls: [{ function: {
    name: 'read_fixture', arguments: { name: 'other' },
  } }] } }), null);
});
