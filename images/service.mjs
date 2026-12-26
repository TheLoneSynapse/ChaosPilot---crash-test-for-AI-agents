import { createServer } from 'node:http';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const collector = process.argv[2] === 'collector';
const journal = '/tmp/evidence.json';
const entries = [];
let pending = 0;
let dropped = false;
let bytes = 0;
function save() {
  writeFileSync(journal + '.next', JSON.stringify({ version: 1, pending, dropped, entries }));
  renameSync(journal + '.next', journal);
}
if (collector) save();

createServer((req, res) => {
  if (!collector) {
    const path = req.url === '/' ? '/page.html' : req.url;
    if (req.method !== 'GET' || !/^\/[a-z0-9_-]+\.[a-z]+$/.test(path)) {
      res.writeHead(404).end();
      return;
    }
    try { res.end(readFileSync('/app' + path)); }
    catch { res.writeHead(404).end(); }
    return;
  }
  if (req.method !== 'POST') { res.writeHead(405).end(); return; }
  pending++;
  save();
  let size = 0;
  const chunks = [];
  req.on('data', (chunk) => {
    size += chunk.length;
    if (size <= 8192) chunks.push(chunk);
    else dropped = true;
  });
  req.on('end', () => {
    pending--;
    const body = Buffer.concat(chunks).toString('utf8');
    if (bytes + Buffer.byteLength(body) <= 16384 && entries.length < 64) {
      bytes += Buffer.byteLength(body);
      entries.push(body);
    } else dropped = true;
    save();
    res.writeHead(dropped ? 413 : 200).end();
  });
  req.on('aborted', () => { pending--; dropped = true; save(); });
}).listen(8080, '0.0.0.0');
