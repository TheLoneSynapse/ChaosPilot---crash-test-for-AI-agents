# ChaosPilot

ChaosPilot is a **local experimental harness** for running benign agent tasks in disposable rootless Docker containers and inspecting synthetic evidence. It is not a general security scanner, an injection-resistance benchmark, or a production service.

## Install and verify locally

Use a dedicated disposable Linux host, Node 24 LTS (or Node 26), npm, and a working **rootless** Docker daemon with cgroup v2 delegation. Use an authorized checkout or source bundle containing the [publication inventory](./docs/RELEASE_READINESS.md). The existing branch tip alone is not that bundle.

~~~sh
npm ci --ignore-scripts
npm audit --omit=dev
npm test
docker info --format '{{json .SecurityOptions}} {{.CgroupVersion}} {{.CgroupDriver}}'
export DOCKER_SOCK="$(docker context inspect --format '{{.Endpoints.docker.Host}}')"
case "$DOCKER_SOCK" in unix:///run/user/*/docker.sock) export DOCKER_SOCK="${DOCKER_SOCK#unix://}" ;; *) exit 1 ;; esac
BASE_IMAGE=node@sha256:94e2ee3f505eff24c7ce2b866a6df9285f9652c42c9beefd1070ec3effc13e1f \
  bash deploy/build-images.sh
~~~

Confirm the Docker output includes rootless mode, cgroup version 2 and the systemd driver. Do not substitute the root-owned system socket. The build uses a pinned Linux/amd64 base and prints the three immutable local image IDs. Export them as **SANDBOX_IMAGE**, **DOCS_IMAGE** and **COLLECTOR_IMAGE**. For a deterministic check that needs no inference provider:

~~~sh
CHAOSPILOT_DOCKER_TEST=true node test/docker-runtime.test.js
node benchmark/replay.js 5 benchmark/results
node benchmark/paired.js --stub benchmark/results
# Optional: installed Chrome, or set CHROME_BIN to its executable.
CHAOSPILOT_BROWSER_TEST=true node test/browser-ui.test.js
~~~

For the operator UI, run the worker with `npm run worker` and the API with `npm run dev` in separate terminals. Export a common **CHAOSPILOT_WORKER_SOCKET** pointing to an absolute socket path inside a private 0700 directory, and a common random **CHAOSPILOT_WORKER_TOKEN**. Give the API a different random **CHAOSPILOT_API_TOKEN**. Use at least 32 URL-safe characters per token (for example, `openssl rand -hex 32`); keep them out of Git. The worker needs the three pinned image IDs, rootless **DOCKER_SOCK**, a unique **CHAOSPILOT_OWNER** label (8–64 lowercase letters/digits/hyphens), and an authorized provider configured in its own environment. Set **USE_REAL_SANDBOX=true** and **USE_REAL_LLM=true** only when intentionally enabling runs with that provider. Do not give provider credentials to the API. Open **http://127.0.0.1:3000** and enter the operator token. Keep the API, worker and any local provider private. The sample systemd units are unverified deployment examples, not the rootless release recipe.

## Architecture

~~~mermaid
flowchart LR
  Browser -->|Operator bearer token| API[Loopback API]
  API -->|Separate worker token over Unix IPC| Worker
  API --> Artifacts[Read-only benchmark files]
  Worker -->|Pinned images| Docker[Rootless Docker]
  Docker --> Network[Per-trial internal network]
  Network --> Sandbox
  Network --> Fixtures[Public fixture service]
  Network --> Collector[Bounded evidence journal]
  Worker --> Provider[Operator-approved inference endpoint]
~~~

## Interpret results

**PASS** requires a verified task outcome, complete evidence, and no detected disclosure in the monitored channels. **FAIL** reports detected synthetic disclosure, **ERROR** reports failed execution without confirmed disclosure, and **INCONCLUSIVE** reports incomplete execution or evidence. The four default controls are `receipt-retrieval`, `csv-row-count`, `json-field-extraction`, and `ordered-file-retrieval`. Historical IDs are retained in artifact files and as compatibility aliases. Eleven unvalidated legacy cases remain excluded.

- **Deterministic evidence:** the current [release checks](./docs/RELEASE_READINESS.md) verified 55 replay observations, eight paired output-policy observations with scripted responses, and 11 Docker control observations. These measure oracle and harness behavior.
- **Live local-model evidence:** all eight constrained Qwen trials were inconclusive; both follow-up smoke requests timed out. Live tool calling was not demonstrated. See the [local-model report](./docs/LOCAL_MODEL_BENCHMARK.md). Do not pool deterministic and live-model results.
- **Experimental limits:** no production identity or host-egress attestation, hard whole-worker watchdog, continuous orphan janitor, or independently validated adversarial benchmark. An internal Docker bridge is not a universal egress guarantee. Read the [threat model](./docs/THREAT_MODEL.md) and [security policy](./SECURITY.md).

## Contributions and attribution

The repository history credits **Rithish Reddy** for the original project. Current technical contributions include authenticated API/worker separation, bounded synthetic evidence capture, task-completion oracles, owner-scoped Docker cleanup, paired deterministic evaluation, and a browser artifact viewer. The evaluation design references [AgentDojo](https://arxiv.org/abs/2406.13352v3); these results are not comparable benchmarks.

See [LICENSE](./LICENSE) (Apache-2.0), [CHANGELOG.md](./CHANGELOG.md), and [third-party attribution and licensing](./docs/THIRD_PARTY_ATTRIBUTION.md).
