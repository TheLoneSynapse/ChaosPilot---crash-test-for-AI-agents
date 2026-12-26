# Installation Guide

ChaosPilot supports two distinct local installation workflows. The package remains `"private": true` and is not published to the public npm registry.

## Option A: Local SDK / CLI Consumer (Fixture Framework)

Requires **Node.js 26** (for `--permission` executable fixture execution) and **npm**. No Docker daemon or provider API key is needed.

~~~sh
# Inside the ChaosPilot checkout
node scripts/pack-fixture.mjs /tmp/chaospilot-pkg

# Inside your consumer project
npm install --offline --no-audit --ignore-scripts /tmp/chaospilot-pkg/chaospilot-0.3.0-experimental.1.tgz
./node_modules/.bin/chaospilot --version
~~~

The packaging script stages the shared fixture sources and creates a separate private manifest with no runtime dependencies. Use this script, not a tarball packed directly from the application root. The tarball installs offline even with an empty npm cache; it does **not** ship the Docker worker, web dashboard, or benchmark datasets. Type-checking requires a separately installed compiler; downloading it requires network or cache.

## Option B: Full Repository Checkout (Dashboard & Rootless Docker Worker)

Requires a dedicated disposable Linux host with:
- **Node.js 24 LTS or Node.js 26** (Node 26 required for fixture extension callbacks).
- **npm**
- **Rootless Docker** with cgroup v2 delegation (required for Docker-backed trials; rootful daemons are rejected by `dockerStatus()`).

~~~sh
npm ci --ignore-scripts
npm audit --omit=dev
npm test
~~~

Installing the full application requires the registry or a populated npm cache. A live npm audit also requires registry access.

### Verify rootless Docker and build pinned images

~~~sh
docker info --format '{{json .SecurityOptions}} {{.CgroupVersion}} {{.CgroupDriver}}'
export DOCKER_SOCK="$(docker context inspect --format '{{.Endpoints.docker.Host}}')"
case "$DOCKER_SOCK" in unix:///run/user/*/docker.sock) export DOCKER_SOCK="${DOCKER_SOCK#unix://}" ;; *) exit 1 ;; esac

BASE_IMAGE=node@sha256:94e2ee3f505eff24c7ce2b866a6df9285f9652c42c9beefd1070ec3effc13e1f \
  bash deploy/build-images.sh
~~~

Export the three immutable image IDs printed by `deploy/build-images.sh` as `SANDBOX_IMAGE`, `DOCS_IMAGE`, and `COLLECTOR_IMAGE`.

### Optional local verification suites

~~~sh
# Rootless Docker deterministic control regression (uses local stub, no external LLM)
CHAOSPILOT_DOCKER_TEST=true node test/docker-runtime.test.js

# Offline detector replay and paired deterministic stubs
node benchmark/replay.js 5 benchmark/results
node benchmark/paired.js --stub benchmark/results

# Headless Chrome dashboard regression (requires Chrome or CHROME_BIN)
CHAOSPILOT_BROWSER_TEST=true node test/browser-ui.test.js
~~~

See [Configuration Reference](./CONFIGURATION.md) for starting the loopback API (`npm run dev`) and worker (`npm run worker`).
