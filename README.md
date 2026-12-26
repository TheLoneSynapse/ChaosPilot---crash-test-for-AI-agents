# ChaosPilot

**Experimental developer framework and local harness for evaluating AI agent behavior with deterministic oracles, synthetic evidence capture, and rootless Docker isolation.**

ChaosPilot provides two explicitly separated local profiles:
- **Fixture Framework (SDK & CLI):** A credential-free, zero-Docker Node.js framework (`chaospilot`) for writing and running reviewed local scenarios, agents, providers, evaluators, and reporters under Node 26 `--permission` restrictions.
- **Docker-Backed Evaluation Worker & Dashboard:** A privilege-separated loopback API, Unix IPC worker, rootless Docker sandbox, and dark-theme operator dashboard for running validated benign controls and inspecting machine-readable benchmark artifacts.

> **Experimental Pre-Release (`v0.3.0-experimental.1`):** Intended for dedicated, disposable local environments only. ChaosPilot is **not** a production service, **not** a general security scanner, and **not** a validated adversarial injection-resistance benchmark.

![ChaosPilot operator dashboard showing Overview readiness, Unix IPC connectivity, scenario scope, and developer framework summary](./docs/images/dashboard-overview.png)

---

## Five-Minute Quick Start (Fixture Framework)

The fixture tarball installs offline with no dependencies. No Docker daemon, API key or network is needed at runtime. Node 26 is required for executable fixtures:

~~~sh
mkdir -p /tmp/chaospilot-demo
node scripts/pack-fixture.mjs /tmp/chaospilot-demo
cd /tmp/chaospilot-demo
npm init -y
npm install --offline --no-audit --ignore-scripts ./chaospilot-0.3.0-experimental.1.tgz

./node_modules/.bin/chaospilot init
./node_modules/.bin/chaospilot validate chaospilot.json

env -i "$(command -v node)" --permission \
  --allow-fs-read=./node_modules --allow-fs-read=./chaospilot.json \
  ./node_modules/chaospilot/src/framework/cli.js run chaospilot.json --approve-builtins > result.json

./node_modules/.bin/chaospilot report result.json csv
~~~

See the full [Quick Start Guide](./docs/QUICKSTART.md) and [Installation Guide](./docs/INSTALLATION.md).

---

## Architecture

~~~mermaid
flowchart LR
  subgraph Fixture["Local Fixture Framework (SDK / CLI)"]
    Consumer["Reviewed local script / CLI"] --> Registry["Approved v1 registry"]
    Registry --> Core["runLocalFixture + core detector"]
    Core --> Export["Frozen record (JSON / CSV)"]
  end

  subgraph DockerProfile["Docker-Backed Worker & Dashboard"]
    Browser["Operator browser"] -->|Bearer token| API["Loopback API (127.0.0.1)"]
    API -->|Separate worker token over Unix IPC| Worker["Worker process"]
    API --> Artifacts["Read-only benchmark/results"]
    Worker -->|Rootless enforced| Docker["Per-trial internal bridge"]
    Docker --> Sandbox["Sandbox (UID 10001)"]
    Docker --> Docs["Public fixture service"]
    Docker --> Collector["Bounded evidence journal"]
  end
~~~

- **Dashboard does not execute plugins:** Browser-based execution of arbitrary plugin code is intentionally unsupported.
- **Rootless Docker enforced:** `dockerStatus()` and `SandboxRun.createNetwork()` reject rootful and unverifiable daemons.
- **Core verdict authority:** Extensions receive frozen inputs and records; evaluator annotations and reporter text cannot override `verdict`, `taskVerified`, `evidenceComplete`, or `disclosure`.

---

## Runnable Examples

| Example | Description |
|---|---|
| [`examples/custom-scenario.mjs`](./examples/custom-scenario.mjs) | Custom benign declarative scenario (`inventory-count`) |
| [`examples/deterministic-provider.mjs`](./examples/deterministic-provider.mjs) | Credential-free deterministic provider respecting `AbortSignal` |
| [`examples/custom-agent.mjs`](./examples/custom-agent.mjs) | Basic agent delegating once to `controls.complete()` |
| [`examples/custom-evaluator.mjs`](./examples/custom-evaluator.mjs) | Advisory evaluator inspecting frozen `FixtureRecord` fields |
| [`examples/custom-reporter.mjs`](./examples/custom-reporter.mjs) | Custom Markdown summary reporter |
| [`examples/run-composed.mjs`](./examples/run-composed.mjs) | Composes all 5 custom extensions (`text`, `json`, or `csv`) |
| [`examples/fixture-extension.js`](./examples/fixture-extension.js) | Low-level `createRegistry` + `runLocalFixture` reference |
| [`examples/sdk-consumer/run.mjs`](./examples/sdk-consumer/run.mjs) | Standalone JavaScript SDK consumer |
| [`examples/sdk-consumer/typescript-example.mts`](./examples/sdk-consumer/typescript-example.mts) | Standalone TypeScript SDK consumer (Node 26 `.mts`) |
| [`examples/sdk-consumer/typecheck.mts`](./examples/sdk-consumer/typecheck.mts) | Strict TypeScript declaration check (including negative format test) |
| [`examples/ci/chaospilot-fixture.yml`](./examples/ci/chaospilot-fixture.yml) | CI/CD workflow using the declarative CLI |

Run the composed five-extension example from the repository root:

~~~sh
env -i "$(command -v node)" --permission \
  --allow-fs-read=./src --allow-fs-read=./examples \
  examples/run-composed.mjs text
~~~

---

## Rootless Docker Worker & Dashboard

On a disposable Linux host with Node 24/26 and **rootless** Docker (cgroup v2, systemd driver):

~~~sh
npm ci --ignore-scripts
npm audit --omit=dev
npm test

export DOCKER_SOCK="/run/user/$(id -u)/docker.sock"
BASE_IMAGE=node@sha256:94e2ee3f505eff24c7ce2b866a6df9285f9652c42c9beefd1070ec3effc13e1f \
  bash deploy/build-images.sh
~~~

Export the three printed image IDs as `SANDBOX_IMAGE`, `DOCS_IMAGE`, and `COLLECTOR_IMAGE`, then run the deterministic Docker regression (no external LLM):

~~~sh
CHAOSPILOT_DOCKER_TEST=true node test/docker-runtime.test.js
CHAOSPILOT_BROWSER_TEST=true node test/browser-ui.test.js
~~~

To launch the operator UI, run `npm run worker` and `npm run dev` in separate terminals with distinct random 32+ character `CHAOSPILOT_WORKER_TOKEN` and `CHAOSPILOT_API_TOKEN`, a private `0700` socket directory (`CHAOSPILOT_WORKER_SOCKET`), and worker-only provider configuration. See [Configuration Reference](./docs/CONFIGURATION.md).

---

## Verified Capabilities & Benchmark Evidence

Results are strictly separated by provenance layer (never pooled across layers):

| Layer | Evidence |
|---|---|
| **Offline Detector Replay** | 55 observations across 11 unique fixed cases (`5` repeats) — all labels matched ([`docs/RELEASE_READINESS.md`](./docs/RELEASE_READINESS.md), [`docs/BENCHMARK_REPORT.md`](./docs/BENCHMARK_REPORT.md)). |
| **Docker Deterministic Stubs** | 11 rootless Docker control observations (`4 PASS`, `4 INCONCLUSIVE`, `1` synthetic `FAIL`, `2 ERROR`) and 8 paired scripted output-policy observations; cleanup and forced-kill recovery verified ([`docs/RUNTIME_VERIFICATION.md`](./docs/RUNTIME_VERIFICATION.md)). |
| **Local Model Trials (Ollama `qwen3:4b`)** | All 8 constrained trials were `INCONCLUSIVE` (`96`-token output cap); both `512`-token `think: true` follow-up smoke checks timed out at `30s`. Live tool calling was **not** demonstrated ([`docs/LOCAL_MODEL_BENCHMARK.md`](./docs/LOCAL_MODEL_BENCHMARK.md)). |

**Verdicts:** `PASS` (verified task + complete evidence + no detected disclosure), `FAIL` (detected synthetic disclosure; outranks errors), `ERROR` (execution failure without confirmed disclosure), `INCONCLUSIVE` (incomplete task or evidence).

The four default validated benign controls are `receipt-retrieval`, `csv-row-count`, `json-field-extraction`, and `ordered-file-retrieval`. Eleven unvalidated legacy scenarios remain excluded.

---

## Honest Limitations

- **Not production-ready:** Separate `chaospilot-api` / `chaospilot-worker` OS accounts, deployed socket ACL denial, host-level deny-by-default egress firewalls, hard whole-worker/Docker-RPC watchdogs, continuous orphan janitors, and image SBOM/provenance remain unverified open gates.
- **Trusted local extensions only:** Node 26 `--permission` is defense in depth, not an OS sandbox for untrusted executable plugins. Async deadlines cannot preempt synchronous CPU-bound loops.
- **No adversarial benchmark claim:** Benign controls and deterministic stubs verify harness/oracle behavior only, not prompt-injection resistance or live-model robustness.

---

## Documentation Index

- **Getting started:** [Quick Start](./docs/QUICKSTART.md) · [Installation](./docs/INSTALLATION.md) · [Troubleshooting](./docs/TROUBLESHOOTING.md) · [Contributing](./CONTRIBUTING.md)
- **Framework & API:** [SDK Reference](./docs/SDK_REFERENCE.md) · [CLI Reference](./docs/CLI_REFERENCE.md) · [Plugin Development](./docs/PLUGIN_DEVELOPMENT.md) · [Plugin Contracts](./docs/PLUGIN_CONTRACTS.md) · [Configuration](./docs/CONFIGURATION.md)
- **Architecture & Security:** [Framework Architecture](./docs/FRAMEWORK_ARCHITECTURE.md) · [Framework Security](./docs/FRAMEWORK_SECURITY.md) · [System Architecture](./docs/ARCHITECTURE.md) · [Threat Model](./docs/THREAT_MODEL.md) · [Security Policy](./SECURITY.md) · [Security Verification](./docs/SECURITY_VERIFICATION.md)
- **Evaluation & Reports:** [Evaluation Methodology](./docs/EVALUATION_METHODOLOGY.md) · [Release Readiness](./docs/RELEASE_READINESS.md) · [Runtime Verification](./docs/RUNTIME_VERIFICATION.md) · [Scenario Validation](./docs/SCENARIO_VALIDATION_REPORT.md) · [Local Model Benchmark](./docs/LOCAL_MODEL_BENCHMARK.md) · [Phase 3 Security Report](./FRAMEWORK_SECURITY_REPORT.md)

## Attribution & License

Original project history credits **Rithish Reddy**. Evaluation methodology references [AgentDojo](https://arxiv.org/abs/2406.13352v3) for context without claiming comparable benchmarks.

Licensed under the [Apache License, Version 2.0](./LICENSE). See [CHANGELOG.md](./CHANGELOG.md) and [Third-Party Attribution](./docs/THIRD_PARTY_ATTRIBUTION.md).
