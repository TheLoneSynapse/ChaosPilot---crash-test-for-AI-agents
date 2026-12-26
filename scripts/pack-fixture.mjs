import { access, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = resolve(process.argv[2] ?? '.');
const staging = await mkdtemp(join(tmpdir(), 'chaospilot-package-'));
try {
  const { name, version, license, type, exports, bin, engines } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const files = ['LICENSE', 'src/framework', 'src/detect.js', 'examples/sdk-consumer',
    'examples/fixture-extension.js', 'docs/SDK_REFERENCE.md', 'docs/CLI_REFERENCE.md',
    'docs/PLUGIN_CONTRACTS.md', 'docs/THIRD_PARTY_ATTRIBUTION.md'];
  for (const path of files) {
    await mkdir(dirname(join(staging, path)), { recursive: true });
    await cp(join(root, path), join(staging, path), { recursive: true });
  }
  await cp(join(root, 'FIXTURE_PACKAGE.md'), join(staging, 'README.md'));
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
    name, version, license, private: true, type, exports, bin, engines,
  }, null, 2) + '\n');
  await mkdir(destination, { recursive: true });
  execFileSync('npm', ['pack', '.', '--ignore-scripts', '--pack-destination', destination], {
    cwd: staging, stdio: 'inherit',
  });
} finally { await rm(staging, { recursive: true, force: true }); }
