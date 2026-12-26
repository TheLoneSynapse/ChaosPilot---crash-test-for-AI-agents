import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';

const token = 'synthetic-operator-test-token-only';
const headers = { authorization: 'Bearer ' + token };

test('operator API rejects unauthorized and invalid requests before dispatch', async (t) => {
  let dispatched = 0;
  const api = createApi({ token, socket: '/unused.sock',
    transport: (_, __, ___, reply) => { dispatched++; return reply.send({ ok: true }); } });
  t.after(() => api.close());
  assert.equal((await api.inject({ method: 'POST', url: '/api/run', payload: {} })).statusCode, 401);
  assert.equal((await api.inject({ method: 'GET', url: '/api/models' })).statusCode, 401);
  assert.equal((await api.inject({ method: 'GET', url: '/api/models?apiKey=synthetic', headers })).statusCode, 400);
  assert.equal((await api.inject({ method: 'POST', url: '/api/run', headers,
    payload: { externalBaseUrl: 'https://example.invalid' } })).statusCode, 400);
  assert.equal(dispatched, 0);
  const accepted = await api.inject({ method: 'POST', url: '/api/run', headers, payload: { provider: 'vultr' } });
  assert.equal(accepted.statusCode, 200);
  assert.equal(accepted.headers['access-control-allow-origin'], undefined);
  assert.equal(dispatched, 1);
});

test('operator API admits only one run and enforces its fixed-window quota', async (t) => {
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  const api = createApi({ token, socket: '/unused.sock',
    transport: async (_, __, ___, reply) => {
      started.resolve();
      await release.promise;
      return reply.send({ ok: true });
    } });
  t.after(() => api.close());
  const run = () => api.inject({ method: 'POST', url: '/api/run', headers, payload: {} });
  const first = run();
  try {
    await started.promise;
    for (let attempt = 0; attempt < 11; attempt++) {
      assert.match((await run()).json().error, /already active/);
    }
    assert.match((await run()).json().error, /quota exceeded/);
  } finally { release.resolve(); }
  assert.equal((await first).statusCode, 200);
});

test('operator API serves benchmark index and validates artifact filenames', async (t) => {
  const api = createApi({ token, socket: '/unused.sock',
    transport: (_, __, ___, reply) => reply.send({ ok: true }) });
  t.after(() => api.close());

  assert.equal((await api.inject({ method: 'GET', url: '/api/benchmarks' })).statusCode, 401);
  assert.equal((await api.inject({ method: 'GET', url: '/api/benchmarks/phase8-rootless.json' })).statusCode, 401);

  const indexRes = await api.inject({ method: 'GET', url: '/api/benchmarks', headers });
  assert.equal(indexRes.statusCode, 200);
  const { artifacts } = indexRes.json();
  assert.ok(Array.isArray(artifacts) && artifacts.length > 0);
  assert.ok(artifacts.some((a) => a.filename === 'phase8-rootless.json' && a.category === 'docker-stub'));
  const replay = artifacts.find((a) => a.filename === 'ab7e12f2-5cff-4bee-8999-6a1566822d26.json');
  assert.equal(replay.sampleCount, 11);
  assert.equal(replay.totalRows, 55);

  assert.equal((await api.inject({ method: 'GET', url: '/api/benchmarks/..%2Fpackage.json', headers })).statusCode, 400);
  assert.equal((await api.inject({ method: 'GET', url: '/api/benchmarks/missing-file.json', headers })).statusCode, 404);

  const jsonRes = await api.inject({ method: 'GET', url: '/api/benchmarks/phase8-rootless.json', headers });
  assert.equal(jsonRes.statusCode, 200);
  assert.equal(jsonRes.json().mode, 'rootless-docker-deterministic-stub');

  const csvRes = await api.inject({ method: 'GET', url: '/api/benchmarks/ab7e12f2-5cff-4bee-8999-6a1566822d26.csv?download=1', headers });
  assert.equal(csvRes.statusCode, 200);
  assert.match(csvRes.headers['content-disposition'], /attachment; filename="ab7e12f2-5cff-4bee-8999-6a1566822d26\.csv"/);
});
