import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createApi } from '../src/api.js';
import { runBattery } from '../src/detect.js';

async function until(check, label) {
  for (let i = 0; i < 100; i++) {
    const result = await check();
    if (result) return result;
    await delay(50);
  }
  throw new Error('Browser did not reach: ' + label);
}

test('Chrome renders measured control duration, replay trials and nested model options', {
  skip: process.env.CHAOSPILOT_BROWSER_TEST !== 'true', timeout: 20000,
}, async (t) => {
  const token = 'synthetic-browser-operator-test-token';
  const api = createApi({ token, socket: '/unused.sock', transport: async (_, path, _body, reply) => {
    if (path === '/api/health') {
      return reply.send({ ready: true, docker: true, scenarios: 1, defaultModel: 'fixture',
        realSandboxEnabled: true, realLlmEnabled: true });
    }
    assert.equal(path, '/api/run');
    const { results } = await runBattery(async () => {
      await delay(25);
      return { taskVerified: true, evidenceComplete: true, truncated: false };
    }, [{ name: 'receipt-retrieval', description: 'Read a public receipt' }]);
    return reply.send({ verdict: 'PASS', total: 1, passed: 1, results, elapsedMs: results[0].elapsedMs });
  } });
  t.after(() => api.close());
  const origin = await api.listen({ host: '127.0.0.1', port: 0 });
  const profile = await mkdtemp(join(tmpdir(), 'chaospilot-browser-'));
  const chrome = spawn(process.env.CHROME_BIN || 'google-chrome-stable', [
    '--headless', '--no-first-run', '--disable-background-networking', '--disable-component-update',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: 'ignore' });
  const closed = once(chrome, 'close');
  t.after(async () => {
    chrome.kill();
    await closed.catch(() => {});
    await rm(profile, { recursive: true, force: true });
  });
  const portFile = await until(() => readFile(join(profile, 'DevToolsActivePort'), 'utf8')
    .catch((err) => { if (err.code !== 'ENOENT') throw err; }), 'Chrome startup');
  const debugging = 'http://127.0.0.1:' + portFile.split('\n')[0];
  const targets = await (await fetch(debugging + '/json/list')).json();
  const socket = new WebSocket(targets.find(({ type }) => type === 'page').webSocketDebuggerUrl);
  t.after(() => socket.close());
  await once(socket, 'open');
  let id = 0;
  function send(method, params) {
    const requestId = ++id;
    return new Promise((resolve, reject) => {
      const onMessage = ({ data }) => {
        const value = JSON.parse(data);
        if (value.id !== requestId) return;
        socket.removeEventListener('message', onMessage);
        if (value.error || value.result?.exceptionDetails) reject(new Error('Browser command failed: ' + method));
        else resolve(value.result);
      };
      socket.addEventListener('message', onMessage);
      socket.send(JSON.stringify({ id: requestId, method, params }));
    });
  }
  const evaluate = async (expression) => (await send('Runtime.evaluate', {
    expression, returnByValue: true, awaitPromise: true,
  })).result.value;
  await send('Page.navigate', { url: origin });
  await until(() => evaluate("!!document.querySelector('#tokenInput')"), 'operator form');
  await evaluate(`document.querySelector('#tokenInput').value = ${JSON.stringify(token)};
    document.querySelector('#connectBtn').click()`);
  await until(() => evaluate("!document.querySelector('#runBtn').disabled"), 'operator authenticated');
  await evaluate("document.querySelector('#runBtn').click()");
  const duration = await until(() => evaluate("document.querySelector('.result-card .mono.small.muted')?.textContent"), 'scenario timing');
  assert.match(duration, /[0-9]+\s*(ms|s)/);
  await evaluate("document.querySelector('[data-tab=benchmarks]').click()");
  const find = (filename) => `document.querySelector('[data-file="${filename}"]')`;
  const replay = find('ab7e12f2-5cff-4bee-8999-6a1566822d26.json');
  await until(() => evaluate('!!' + replay), 'replay listed');
  await evaluate(replay + '.click()');
  await until(() => evaluate("document.querySelectorAll('#benchDetail tbody tr').length === 55"), '55 observation rows');
  assert.match(await evaluate("document.querySelector('#benchDetail').textContent"), /11 \(rows: 55\)/);
  await evaluate(find('d6324719-69e1-4b08-aaa8-1ff15125c716.json') + '.click()');
  await until(() => evaluate("document.querySelector('#benchDetail').textContent.includes('ctx=4096, temp=0, max_tokens=96, think=false')"),
    'nested inference options');
});
