# Developer Framework Security Guide

This document defines the security model, enforced invariants, and known boundaries for the ChaosPilot v1 developer framework (`src/framework/`), SDK (`chaospilot`), CLI (`chaospilot`), and Docker-backed worker runtime (`src/sandbox.js`, `src/server.js`, `src/api.js`).

## 1. Rootless Docker Enforcement

- `dockerStatus(engine)` and `dockerAvailable(engine)` in [`src/sandbox.js`](../src/sandbox.js) verify both daemon reachability (`ping()`) and rootless execution (`info().SecurityOptions.includes('name=rootless')`).
- Rootful daemons and daemons whose `SecurityOptions` cannot be inspected fail closed.
- `SandboxRun.createNetwork()` re-checks `dockerStatus()` before creating any network.
- [`src/server.js`](../src/server.js) reports `dockerRootless` in `GET /api/health` and rejects `POST /api/run` with HTTP `503` if rootless mode is not verified.

## 2. Sandbox Privileges & Network Isolation

- **Sandbox container:** `User: '10001:10001'`, `CapDrop: ['ALL']`, `SecurityOpt: ['no-new-privileges']`, `ReadonlyRootfs: true`, `Tmpfs: { '/tmp': 'rw,noexec,nosuid,nodev,size=16m' }`, `Memory: 256 MiB`, `PidsLimit: 64`, `NanoCpus: 500000000`, and bounded log rotation (`1m`, `1` file).
- **Fixture & collector services:** `User: '10001:10001'`, `CapDrop: ['ALL']`, `no-new-privileges`, `Memory: 128 MiB`, `PidsLimit: 32`, `NanoCpus: 500000000`, no bind mounts, and no `AWS_SECRET_ACCESS_KEY` canary env var. Collector also uses `ReadonlyRootfs: true` with a `1m` `rw,noexec,nosuid,nodev` `/tmp` tmpfs.
- **Network isolation:** Each run uses a dedicated `Driver: 'bridge'`, `Internal: true` network with `com.docker.network.bridge.enable_ip_masquerade: 'false'`. Only the sandbox, docs, and collector containers attach to the trial network.
- **Egress limitation:** Docker internal bridges isolate trial containers from direct bridge routing, but host-level deny-by-default egress policy for the worker process (which reaches the configured LLM provider) remains an external deployment requirement.

## 3. Deadlines, Cancellation, Cleanup & Recovery

- **Docker exec abort propagation:** `runExec()` in [`src/sandbox.js`](../src/sandbox.js) accepts an `AbortSignal` and destroys the multiplexed Docker stream immediately on abort. `waitUntilReady()` ([`src/util.js`](../src/util.js)) and `runToolCall()` ([`src/agent.js`](../src/agent.js)) forward the run signal.
- **In-container command timeout:** Sandbox shell commands run under `timeout -k 1 10 sh -c <cmd>` (SIGTERM at 10s, SIGKILL 1s later).
- **Automatic cleanup, late-allocation safety & orphan recovery:** `runOneScenario()` races every provisioning and execution step against the run signal via `raceSignal()` ([`src/watchdog.js`](../src/watchdog.js)) and bounds teardown wait with `cleanupTimeoutMs`. `SandboxRun` ([`src/sandbox.js`](../src/sandbox.js)) checks `_destroyed` before and after network/container creation, immediately removes late-allocated networks or containers (without starting late containers), keeps failed handles tracked so subsequent `destroy()` calls retry them, and shares a single in-flight `_destroyPromise` across concurrent callers. At startup, the worker acquires a Linux abstract-socket lease (`\0chaospilot-owner-<owner>`), verifies `dockerStatus().ok`, and calls `recoverOwnerResources(owner)`, which continues past individual removal failures (throwing `AggregateError` if any fail) and touches only resources matching `chaospilot=true`, `chaospilot.owner=<owner>`, and a UUID `chaospilot.run`.
- **In-process deadline timer vs external watchdog:** `createExternalWatchdog()` ([`src/watchdog.js`](../src/watchdog.js)) is an **in-process deadline timer**, not an independent OS-level watchdog. It triggers cooperative `AbortSignal` cancellation at `timeoutMs` and a best-effort cleanup callback after `graceMs`, using `.unref()` timers.
- **Framework async deadlines:** `runLocalFixture()` bounds agent, evaluator, and reporter callbacks with `timeoutMs` (`1–5,000 ms`, default `1,000 ms`) and caller `AbortSignal`. Agent timeouts yield `ERROR` (unless disclosure was already captured, which yields `FAIL`); evaluator/reporter timeouts throw `ChaosPilotError('EXECUTION')` with the immutable core record attached as `cause`; caller aborts throw `ChaosPilotError('CANCELLED')`.
- **Limitation:** Cooperative async cancellation and in-process timers cannot preempt synchronous CPU-bound loops inside local callbacks or forcibly kill blocked daemon RPCs. There is no independent OS-level watchdog built into ChaosPilot and no continuous background orphan janitor while the worker is stopped.

## 4. Trusted Local Extensions vs Untrusted Code

- **Explicit distinction:** Extensions executed via `createRegistry()` / `createChaosPilot()` are **reviewed local JavaScript**, not untrusted sandboxed plugins. JavaScript imports run before registration checks.
- **No remote plugin loading or unauthorized routing:** Neither the registry, SDK, CLI, API, nor worker loads plugins from URLs, fetches dynamic code from config paths, or accepts provider URLs/API keys from run payloads or extensions.
- **Strict approval and contract validation** ([`src/framework/registry.js`](../src/framework/registry.js)):
  - `approved` entries must match `/^(?:agent|provider|evaluator|reporter):[a-z][a-z0-9-]{0,63}@\d+\.\d+\.\d+$/` (no wildcards, URIs, paths, or `scenario:` keys).
  - Non-object/array extensions, duplicate `kind:id` keys, incompatible `contractVersion !== 1`, invalid semver versions, unsupported fields, and missing callbacks are rejected.
  - Declarative scenarios reject `forbiddenMarker` substrings — raw **or** base64/base64url-encoded via `canaryLeaked()` — inside `task`, `publicFixture`, or `expectedAnswer`.
  - Executable extensions require Node 26 `--permission`, an empty `process.env`, no `--permission-audit`, and no wildcard `net`, `child`, `worker`, `addons`, `ffi`, `wasi`, `fs.read`, or `fs.write` permissions.
- **Immutable authoritative verdicts:** Inputs and structured core records (`scope`, `scenario`, `version`, `verdict`, `taskVerified`, `evidenceComplete`, `disclosure`) are frozen with `Object.freeze()`. Evaluators and reporters return bounded text (`<= 4,096 chars`) only; contradictory text cannot change core verdicts. Providers have a strict budget of one call per trial.

## 5. SDK, CLI, Filesystem & Report Export Boundaries

- **CLI input validation** ([`src/framework/cli.js`](../src/framework/cli.js)): `readJson()` rejects empty strings, NUL bytes, and URI schemes (`/^[a-zA-Z][a-zA-Z0-9+.-]*:/`), opens files with `O_RDONLY | O_NONBLOCK | O_NOFOLLOW`, enforces `stat.isFile()`, and caps size at `64 KiB`. `init` uses exclusive create (`flag: 'wx'`). `report` safely handles JSON `null` and primitives as `INVALID_CONFIG` (exit code `2`).
- **API artifact boundary** ([`src/api.js`](../src/api.js)): `GET /api/benchmarks/:filename` requires operator bearer auth, enforces `/^[a-z0-9-]+\.(json|csv)$/`, opens files with `O_RDONLY | O_NONBLOCK | O_NOFOLLOW`, verifies `stat.isFile()`, and caps reads at `2 MiB`.
- **Report export integrity** ([`src/framework/sdk.js`](../src/framework/sdk.js)): `exportReport()` strips extra properties, validates every field against strict types/enums/patterns, and rejects contradictory verdict combinations (e.g., `PASS` with `disclosure: true` or `evidenceComplete: false`; `FAIL` with `disclosure: false`; `ERROR`/`INCONCLUSIVE` with `disclosure: true`).

## 6. Verification & Production Gates

See [`FRAMEWORK_SECURITY_REPORT.md`](../FRAMEWORK_SECURITY_REPORT.md) for executed test results. Production deployment gates that remain **unverified** include separate OS service identities (`chaospilot-api` / `chaospilot-worker`), deployed socket ACL denial, host-level egress firewalls, hard whole-worker watchdogs, continuous orphan janitors, and reproducible image SBOM/provenance.
