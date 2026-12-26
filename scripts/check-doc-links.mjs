import { access, readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? '.');
const ignored = new Set(['.git', '.freebuff', '.agents', '.aws', '.codex', 'node_modules']);
let documents = 0;
let links = 0;
const broken = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const file = join(dir, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (entry.isFile() && file.endsWith('.md')) {
      documents++;
      const markdown = (await readFile(file, 'utf8')).replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1\s*$/gm, '');
      for (const [, target] of markdown.matchAll(/!?\[[^\]\n]+\]\(([^)\s]+)\)/g)) {
        if (/^(#|\/|[a-z][a-z0-9+.-]*:)/i.test(target)) continue;
        links++;
        try { await access(resolve(dirname(file), decodeURIComponent(target.split('#')[0]))); }
        catch { broken.push(file + ': ' + target); }
      }
    }
  }
}
await walk(root);
if (broken.length) throw new Error(broken.join('\n'));
console.log(`Verified ${links} relative file links across ${documents} Markdown files.`);
