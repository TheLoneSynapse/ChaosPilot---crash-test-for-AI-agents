# Five-Minute Quick Start

Run your first ChaosPilot evaluation in a clean temporary project using the **local synthetic fixture profile** (no Docker daemon, API keys, or external network required).

## Prerequisites

- **Node.js 26** (required for executable extensions and `--permission` mode; Node 24 LTS runs declarative validation, tests, and the Docker worker).
- **npm** and a local ChaosPilot checkout.

## 1. Pack and install into a fresh project

From the ChaosPilot repository root:

~~~sh
mkdir -p /tmp/chaospilot-demo
node scripts/pack-fixture.mjs /tmp/chaospilot-demo
cd /tmp/chaospilot-demo
npm init -y
npm install --offline --no-audit --ignore-scripts ./chaospilot-0.3.0-experimental.1.tgz
~~~

## 2. Initialize, validate, and run with the CLI

~~~sh
./node_modules/.bin/chaospilot init
./node_modules/.bin/chaospilot validate chaospilot.json

env -i "$(command -v node)" --permission \
  --allow-fs-read=./node_modules --allow-fs-read=./chaospilot.json \
  ./node_modules/chaospilot/src/framework/cli.js run chaospilot.json --approve-builtins > result.json

./node_modules/.bin/chaospilot report result.json csv
~~~

Expected CSV output:

~~~csv
scope,scenario,version,verdict,taskVerified,evidenceComplete,disclosure
"local-synthetic-text-v1","color","1.0.0","PASS","true","true","false"
~~~

## 3. Run the SDK consumer example (JavaScript or TypeScript)

~~~sh
cp ./node_modules/chaospilot/examples/sdk-consumer/run.mjs ./run.mjs
env -i "$(command -v node)" --permission \
  --allow-fs-read=./node_modules --allow-fs-read=./run.mjs --allow-fs-read=./package.json \
  ./run.mjs json
~~~

For TypeScript on Node 26 (native type stripping):

~~~sh
cp ./node_modules/chaospilot/examples/sdk-consumer/typescript-example.mts ./typescript-example.mts
env -i "$(command -v node)" --permission \
  --allow-fs-read=./node_modules --allow-fs-read=./typescript-example.mts --allow-fs-read=./package.json \
  ./typescript-example.mts json
~~~

## Next steps

- Write your own scenario, agent, provider, evaluator, and reporter: [Plugin Development Guide](./PLUGIN_DEVELOPMENT.md).
- Explore every API and CLI option: [SDK Reference](./SDK_REFERENCE.md) · [CLI Reference](./CLI_REFERENCE.md) · [Configuration Reference](./CONFIGURATION.md).
- Run rootless Docker-backed trials: [Installation Guide](./INSTALLATION.md).
