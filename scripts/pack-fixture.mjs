import { access, copyFile, mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = resolve(process.argv[2] ?? '.');
const staging = await mkdtemp(join(tmpdir(), 'chaospilot-package-'));
try {
  const { name, version, license, type, exports, bin, engines, files } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const sourceRoot = await realpath(root);
  for (const [path, target] of [...['LICENSE', ...files].map((file) => [file, file]), ['FIXTURE_PACKAGE.md', 'README.md']]) {
    const source = join(sourceRoot, path);
    if (await realpath(source) !== source || !(await stat(source)).isFile()) {
      throw new Error(`Package input must be a regular file, not a symlink: ${path}`);
    }
    await mkdir(dirname(join(staging, target)), { recursive: true });
    await copyFile(source, join(staging, target));
  }
  // Shared references to application-only files remain as text in the fixture bundle.
  for (const path of files.filter((name) => name.endsWith('.md'))) {
    const file = join(staging, path);
    const source = await readFile(file, 'utf8');
    // Skip fenced code blocks so literal markdown examples are never rewritten.
    const segments = source.split(/(^(?:```|~~~)[^\n]*\n[\s\S]*?^(?:```|~~~)\s*$)/gm);
    for (let i = 0; i < segments.length; i += 2) {
      let chunk = segments[i];
      const replacements = [];
      for (const [link, label, target] of chunk.matchAll(/\[([^\]\n]+)\]\(([^)\s]+)\)/g)) {
        if (/^(#|\/|[a-z][a-z0-9+.-]*:)/i.test(target)) continue;
        try {
          await access(resolve(dirname(file), decodeURIComponent(target.split('#')[0])));
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
          replacements.push([link, label + ' (source checkout)']);
        }
      }
      for (const [from, to] of replacements) chunk = chunk.replaceAll(from, to);
      segments[i] = chunk;
    }
    await writeFile(file, segments.join(''));
  }
  await writeFile(join(staging, 'package.json'), JSON.stringify({
    name, version, license, private: true, type, exports, bin, engines, files,
  }, null, 2) + '\n');
  await mkdir(destination, { recursive: true });
  execFileSync('npm', ['pack', '.', '--ignore-scripts', '--pack-destination', destination], {
    cwd: staging, stdio: 'inherit',
  });
} finally { await rm(staging, { recursive: true, force: true }); }
