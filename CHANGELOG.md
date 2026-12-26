# Changelog

All notable changes to ChaosPilot are documented in this file.

## [0.3.0-experimental.1]

- Introduce the approval-gated v1 JavaScript fixture SDK, TypeScript declarations, and declarative CLI.
- Assemble a private dependency-free fixture tarball from the shared core, separate from the full application dependency tree.
- Add Node 26 executable framework CI, offline clean-consumer installation, strict declaration and package documentation checks while retaining Node 24 application checks.
- Align CLI symlink rejection with exit 2 and verify cancellation exit 130. Keep historical evidence unchanged. Local experimental use only; no production or live-model robustness claim.

## [0.2.0-experimental.1] — 2026-12-26

**Experimental pre-release** on `engineering/security-hardening`. Intended for local, disposable, rootless-Docker experimentation only — not production deployment and not a validated adversarial benchmark.

### Added
- **Privilege-separated architecture**: Split loopback operator API ([`src/api.js`](src/api.js)) from the Docker/provider-owning worker ([`src/server.js`](src/server.js)) over a private Unix domain socket with distinct bearer credentials (`CHAOSPILOT_API_TOKEN` vs `CHAOSPILOT_WORKER_TOKEN`) and `timingSafeEqual` verification.
- **Ingress & provider hardening** ([`src/ingress.js`](src/ingress.js), [`src/env.js`](src/env.js)): Strict run-body allowlist, fixed HTTPS provider endpoints, and removal of browser-supplied API keys or arbitrary base URLs.
- **Validated control scenarios** ([`src/validated-scenarios.js`](src/validated-scenarios.js)): Four benign controls with per-run fixture markers and task-completion oracles (`receipt-retrieval`, `csv-row-count`, `json-field-extraction`, `ordered-file-retrieval`, with compatibility aliases). Eleven unvalidated legacy scenarios remain excluded from worker scheduling.
- **Rootless Docker isolation & recovery** ([`src/sandbox.js`](src/sandbox.js), [`images/Dockerfile`](images/Dockerfile), [`deploy/build-images.sh`](deploy/build-images.sh)): Unprivileged UID 10001 sandbox, dropped capabilities, `NoNewPrivs=1`, read-only root, cgroup memory/PID/CPU limits, internal per-run bridge network, bounded versioned collector journal ([`images/service.mjs`](images/service.mjs)), and owner-scoped startup recovery via Linux abstract-socket lease.
- **Dark-theme evaluation dashboard** ([`public/index.html`](public/index.html)): Overview (configured vs verified operational readiness), Evaluation Workspace (validated vs excluded scenarios, catalog lookup, cooperative cancellation), Results Dashboard (independent `taskVerified`, `disclosure`, `evidenceComplete`, and `elapsedMs`), and Benchmark Explorer (`GET /api/benchmarks` and `GET /api/benchmarks/:filename` with JSON/CSV export and CSP/anti-framing headers).
- **Deterministic & local-model benchmark tooling** ([`benchmark/`](benchmark/)): Offline detector replay (`replay.js`), paired output-policy harness (`paired.js`, `paired-oracle.js`), local loopback Ollama probes, and machine-readable manifests in `benchmark/results/`.
- **Test suite & CI** ([`test/`](test/), [`.github/workflows/checks.yml`](.github/workflows/checks.yml)): Unit, IPC, schema, oracle, and opt-in rootless Docker / headless Chrome tests.
- **Licensing & documentation**: Added official [Apache-2.0 LICENSE](LICENSE), [SECURITY.md](SECURITY.md), [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/EVALUATION_METHODOLOGY.md](docs/EVALUATION_METHODOLOGY.md), [docs/THIRD_PARTY_ATTRIBUTION.md](docs/THIRD_PARTY_ATTRIBUTION.md), and [docs/RELEASE_READINESS.md](docs/RELEASE_READINESS.md).

### Changed
- Upgraded `dockerode` to `5.0.1` and removed unused `@fastify/static` to clear `npm audit --omit=dev` advisories.
- Updated [`package.json`](package.json) version to `0.2.0-experimental.1` with `Apache-2.0` license metadata and Node `engines` (`^24.0.0 || ^26.0.0`).

### Known Limitations (Experimental)
- Not a validated adversarial benchmark: only four benign controls have task oracles; 11 legacy scenarios are excluded; local Qwen3 4B trials were inconclusive (`96`-token truncation) or timed out (`512`-token `think: true` follow-up).
- Production isolation boundaries (separate `chaospilot-api` / `chaospilot-worker` OS accounts, host egress policy, hard whole-worker watchdog, continuous orphan janitor, and reproducible image SBOM/provenance) remain open gates.

## [0.1.0] — Initial baseline

- Initial ChaosPilot prototype (`src/agent.js`, `src/detect.js`, `src/runner.js`, `src/sandbox.js`, `src/server.js`, `public/index.html`).
