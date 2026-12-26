import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { once } from 'node:events';
import { createApi } from '../src/api.js';

test('real Unix IPC requires separate worker authorization', { timeout: 5000, skip: process.platform !== 'linux' }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'chaospilot-ipc-'));
  const socket = join(directory, 'worker.sock');
  const token = 'synthetic-operator-token-only-0000';
  const workerToken = 'synthetic-worker-token-only-000000';
  const worker = spawn(process.execPath, ['src/server.js'], {
    env: { PATH: process.env.PATH, CHAOSPILOT_WORKER_SOCKET: socket,
      CHAOSPILOT_WORKER_TOKEN: workerToken, USE_REAL_SANDBOX: 'false', USE_REAL_LLM: 'false' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let diagnostic = '';
  let startup = '';
  worker.stdout.on('data', (chunk) => { startup += chunk; });
  worker.stderr.on('data', (chunk) => { diagnostic += chunk; });
  const exited = once(worker, 'exit');
  const api = createApi({ token, workerToken, socket });
  async function direct(authorization) {
    return new Promise((resolve, reject) => {
      const req = request({ socketPath: socket, path: '/api/health',
        headers: authorization ? { authorization } : {} }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.end();
    });
  }
  try {
    for (let i = 0; i < 100; i++) {
      if (startup.includes('ChaosPilot worker listening on its local socket.')) break;
      if (worker.exitCode !== null) throw new Error('Worker exited before listening: ' + diagnostic);
      await setTimeout(20);
    }
    assert.match(startup, /ChaosPilot worker listening on its local socket/);
    assert.equal((await stat(socket)).mode & 0o777, 0o600);
    assert.equal(await direct(), 401);
    assert.equal(await direct('Bearer ' + token), 401);
    assert.equal(await direct('Bearer ' + workerToken), 200);
    assert.equal((await api.inject('/api/health')).statusCode, 401);
    const res = await api.inject({ url: '/api/health', headers: { authorization: 'Bearer ' + token } });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().ready, false);
  } finally {
    await api.close();
    worker.kill();
    await exited;
    await rm(directory, { recursive: true, force: true });
  }
});
