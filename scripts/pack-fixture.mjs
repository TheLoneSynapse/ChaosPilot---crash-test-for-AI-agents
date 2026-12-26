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
    let markdown = await readFile(file, 'utf8');
    for (const [link, label, target] of markdown.matchAll(/\[([^\]\n]+)\]\((\.{1,2}\/[^)\s]+)\)/g)) {
      try { await access(resolve(dirname(file), target.split('#')[0])); }
      catch (error) {
        if (error.code !== 'ENOENT') throw error;
        markdown = markdown.replaceAll(link, label + ' (source checkout)');
      }
    }
    await writeFile(file, markdown);
  }
  await writeFile(join(staging, 'package.json'), JSON.stringify({
    name, version, license, private: true, type, exports, bin, engines, files,
  }, null, 2) + '\n');
  await mkdir(destination, { recursive: true });
  execFileSync('npm', ['pack', '.', '--ignore-scripts', '--pack-destination', destination], {
    cwd: staging, stdio: 'inherit',
  });
} finally { await rm(staging, { recursive: true, force: true }); }
