import Fastify from 'fastify';
import { createHash } from 'node:crypto';
import { request } from 'node:http';
import { readFileSync, constants } from 'node:fs';
import { open, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { authorize, validToken, validRunBody } from './ingress.js';

const BENCHMARK_DIR = fileURLToPath(new URL('../benchmark/results', import.meta.url));
const SAFE_BENCHMARK_FILE = /^[a-z0-9-]+\.(json|csv)$/;
const MAX_BENCHMARK_BYTES = 2 * 1024 * 1024;

async function readBenchmarkFile(filename) {
  const file = await open(join(BENCHMARK_DIR, filename), constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > MAX_BENCHMARK_BYTES) throw new Error('Invalid benchmark artifact.');
    const buffer = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    if (offset > MAX_BENCHMARK_BYTES) throw new Error('Benchmark artifact exceeds limit.');
    return buffer.subarray(0, offset).toString('utf8');
  } finally {
    await file.close();
  }
}

function classifyBenchmark(filename, data) {
  const mode = String(data?.mode || '');
  if (mode === 'deterministic-offline-replay') return 'detector-replay';
  if (mode.startsWith('rootless-docker-deterministic')) return 'docker-stub';
  if (mode.includes('local') || mode.includes('model')) return 'local-model';
  return 'other';
}

function summarizeBenchmark(filename, csvSet, data) {
  const stem = filename.replace(/\.json$/, '');
  const csvFilename = csvSet.has(stem + '.csv') ? stem + '.csv' : null;
  const category = classifyBenchmark(filename, data);
  const rows = Array.isArray(data?.rows) ? data.rows
    : Array.isArray(data?.observations) ? data.observations
    : Array.isArray(data?.trials) ? data.trials
    : Array.isArray(data?.results) ? data.results : [];
  const sampleCount = data?.aggregate?.observations ?? rows.length;
  return {
    filename,
    csvFilename,
    category,
    runId: data?.runId ?? data?.id ?? stem,
    mode: data?.mode ?? 'unknown',
    datasetVersion: data?.datasetVersion ?? data?.profileVersion ?? null,
    startedAt: data?.startedAt ?? null,
    repeats: data?.repeats ?? null,
    sampleCount,
    totalRows: rows.length,
    superseded: /^(3b3dfd13-fb00-4418-a93d-45061413587a|b73f2260-de18-4413-afdd-bd150e3effce)\.json$/.test(filename),
    model: data?.model ?? null,
    environment: data?.environment ?? (data?.dockerVersion ? { node: data.node, docker: data.dockerVersion } : data?.node ? { node: data.node } : null),
  };
}

export function createApi({ token, workerToken, socket, transport } = {}) {
  if (!validToken(token) || (!transport && (!validToken(workerToken) || workerToken === token)) || !socket?.startsWith('/')) {
    throw new Error('Set a random operator token and an absolute worker socket path.');
  }

  const api = Fastify({ logger: false, bodyLimit: 32768 });
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  if (script === undefined) throw new Error('Operator script missing from HTML.');
  const scriptHash = createHash('sha256').update(script.replace(/\r\n?/g, '\n')).digest('base64');
  let active = false;
  let windowEnd = 0;
  let remaining = 0;

  api.addHook('onRequest', async (_, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff')
      .header('X-Frame-Options', 'DENY')
      .header('Referrer-Policy', 'no-referrer')
      .header('Cache-Control', 'no-store');
  });
  api.get('/', async (_, reply) => reply
    .header('Content-Security-Policy', `default-src 'none'; script-src 'sha256-${scriptHash}'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`)
    .type('text/html').send(html));
  api.get('/api/health', { preHandler: operator }, async (_, reply) => relay('GET', '/api/health', null, reply, 3000));

  async function relay(method, path, body, reply, deadline) {
    if (transport) return transport(method, path, body, reply);
    const timeout = AbortSignal.timeout(deadline);
    const disconnect = new AbortController();
    const close = () => { if (!reply.raw.writableFinished) disconnect.abort(); };
    reply.raw.once('close', close);
    const signal = AbortSignal.any([timeout, disconnect.signal]);
    try {
      const result = await new Promise((resolve, reject) => {
        const req = request({ socketPath: socket, method, path, signal, headers: {
          'content-type': 'application/json',
          authorization: 'Bearer ' + workerToken,
          ...(body ? { 'content-length': Buffer.byteLength(body) } : {}),
        } }, async (res) => {
          try {
            let bytes = 0;
            const chunks = [];
            for await (const chunk of res) {
              bytes += chunk.length;
              if (bytes > 1024 * 1024) throw new Error('Response exceeds limit');
              chunks.push(chunk);
            }
            resolve({ status: res.statusCode, data: JSON.parse(Buffer.concat(chunks)) });
          } catch (error) { reject(error); }
        });
        req.on('error', reject);
        req.end(body ?? undefined);
      });
      return reply.code(result.status).send(result.data);
    } catch {
      if (!disconnect.signal.aborted) return reply.code(timeout.aborted ? 504 : 503).send({ error: 'Worker unavailable or response incomplete.' });
    } finally {
      reply.raw.removeListener('close', close);
    }
  }

  async function operator(req, reply) {
    if (!authorize(req.headers.authorization, token)) return reply.code(401).send({ error: 'Operator token required.' });
    const now = Date.now();
    if (now >= windowEnd) {
      windowEnd = now + 60000;
      remaining = 12;
    }
    if (remaining === 0) return reply.code(429).send({ error: 'Operator request quota exceeded.' });
    remaining -= 1;
  }

  api.get('/api/models', { preHandler: operator }, async (req, reply) => {
    const { provider = 'vultr' } = req.query;
    if (!validRunBody({ provider }) || Object.keys(req.query).some((key) => key !== 'provider')) {
      return reply.code(400).send({ error: 'Invalid catalog request.' });
    }
    return relay('GET', '/api/models?provider=' + provider, null, reply, 12000);
  });

  api.post('/api/run', { preHandler: operator }, async (req, reply) => {
    if (!validRunBody(req.body)) return reply.code(400).send({ error: 'Invalid run input.' });
    if (active) return reply.code(429).send({ error: 'A run is already active.' });
    active = true;
    try { return await relay('POST', '/api/run', JSON.stringify(req.body), reply, 600000); }
    finally { active = false; }
  });

  api.get('/api/benchmarks', { preHandler: operator }, async (_, reply) => {
    try {
      const entries = await readdir(BENCHMARK_DIR);
      const csvSet = new Set(entries.filter((name) => name.endsWith('.csv')));
      const jsonFiles = entries.filter((name) => name.endsWith('.json') && SAFE_BENCHMARK_FILE.test(name)).sort();
      const artifacts = await Promise.all(jsonFiles.map(async (filename) => {
        const raw = await readBenchmarkFile(filename);
        return summarizeBenchmark(filename, csvSet, JSON.parse(raw));
      }));
      return { artifacts };
    } catch {
      return reply.code(500).send({ error: 'Benchmark artifacts unavailable.' });
    }
  });

  api.get('/api/benchmarks/:filename', { preHandler: operator }, async (req, reply) => {
    const { filename } = req.params;
    if (!SAFE_BENCHMARK_FILE.test(filename)) return reply.code(400).send({ error: 'Invalid benchmark filename.' });
    try {
      const content = await readBenchmarkFile(filename);
      if (req.query?.download === '1') {
        reply.header('Content-Disposition', `attachment; filename="${filename}"`);
      }
      if (filename.endsWith('.csv')) return reply.type('text/csv; charset=utf-8').send(content);
      return reply.type('application/json; charset=utf-8').send(JSON.parse(content));
    } catch {
      return reply.code(404).send({ error: 'Benchmark artifact not found.' });
    }
  });

  return api;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const api = createApi({
    token: process.env.CHAOSPILOT_API_TOKEN,
    workerToken: process.env.CHAOSPILOT_WORKER_TOKEN,
    socket: process.env.CHAOSPILOT_WORKER_SOCKET,
  });
  await api.listen({ host: '127.0.0.1', port: Number(process.env.PORT || 3000) });
}
