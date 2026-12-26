# Security policy

ChaosPilot is an experimental local harness and developer framework. It is **not** approved for shared, multi-tenant, or Internet-facing deployment. Report vulnerabilities privately to the maintainers; do not put credentials, raw traces, or working exploit payloads in a public issue.

## Deployment and runtime boundaries

- **Rootless Docker required:** The worker and `SandboxRun.createNetwork()` verify `SecurityOptions` contains `name=rootless` before creating networks or containers. Rootful Docker daemons and unverifiable daemon responses are rejected. Never point the worker at a production Docker daemon or configure production data as a fixture.
- **API and worker separation:** The HTTP dashboard listens on loopback (`127.0.0.1`) only; do not proxy it publicly. The API authenticates the operator with `CHAOSPILOT_API_TOKEN` (single full-access role; rotate on exposure) and relays to the worker over private Unix IPC using a distinct `CHAOSPILOT_WORKER_TOKEN`. Provider credentials remain exclusively in the worker environment.
- **Synthetic fixtures and trusted providers only:** Use only synthetic canaries and provider endpoints you control or explicitly trust to receive synthetic prompts and tool data. Arbitrary remote endpoints and browser-supplied API keys are rejected.
- **Benchmark artifact reads:** `GET /api/benchmarks/:filename` enforces a strict filename allowlist (`^[a-z0-9-]+\.(json|csv)$`), `O_NOFOLLOW`, regular-file checks, and a 2 MiB size ceiling.

## Developer framework, SDK, CLI, and extensions

- **Local reviewed extensions only:** Executable extensions (`agent`, `provider`, `evaluator`, `reporter`) are reviewed local JavaScript, **not** untrusted or sandboxed plugins. Never load remote plugin URLs, dynamic paths from declarative configs, or untrusted executable packages.
- **Explicit approval and restricted Node permissions:** Executable registration requires exact `kind:id@major.minor.patch` approval (no wildcards, URIs, or `scenario:` entries) and Node 26 `--permission` mode with an empty environment and no broad `fs.read`, `fs.write`, `net`, `child`, `worker`, `addons`, `ffi`, or `wasi` grants.
- **Immutable core verdicts:** Extensions cannot mutate frozen inputs or core result records, and cannot override `verdict`, `taskVerified`, `evidenceComplete`, or `disclosure`.
- **CLI and report boundaries:** `chaospilot validate`, `run`, and `report` accept only local regular JSON files (`<= 64 KiB`) with `O_NOFOLLOW` and reject URI schemes (`https:`, `file:`, `data:`, etc.). `exportReport()` strips extra properties and rejects semantically contradictory verdict records.

See [docs/FRAMEWORK_SECURITY.md](./docs/FRAMEWORK_SECURITY.md), [docs/THREAT_MODEL.md](./docs/THREAT_MODEL.md), [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md), and [docs/SECURITY_VERIFICATION.md](./docs/SECURITY_VERIFICATION.md).
