# Framework Phase 3 Security Report

Branch: `engineering/framework-phase-1` (no commit, push, package publication, frontend redesign, or privileged system modification performed).

## Summary of Security Hardening

| Area | Change | Files |
|---|---|---|
| **Rootless Docker enforcement** | Added `dockerStatus()` and `dockerRootless()` requiring `ping()` + `SecurityOptions` containing `name=rootless`; fail-closed on rootful or unverifiable daemons. `dockerAvailable()` and `SandboxRun.createNetwork()` now enforce rootless mode; `src/server.js` reports `dockerRootless` in `GET /api/health` and rejects `POST /api/run` with `503` if rootless mode is not verified. | [`src/sandbox.js`](src/sandbox.js), [`src/server.js`](src/server.js) |
| **Sandbox privileges & network isolation** | Added `nodev` to sandbox `/tmp` tmpfs (`rw,noexec,nosuid,nodev,size=16m`) to match collector. Added `Options: { 'com.docker.network.bridge.enable_ip_masquerade': 'false' }` on each per-run `Internal: true` bridge network. | [`src/sandbox.js`](src/sandbox.js) |
| **Abort propagation in Docker exec** | Updated `demuxToStrings()` and `runExec()` to accept an `AbortSignal` and immediately destroy the Docker stream on abort. Forwarded `signal` through `SandboxRun.exec()`, `waitUntilReady()`, and `runToolCall()`. | [`src/sandbox.js`](src/sandbox.js), [`src/util.js`](src/util.js), [`src/agent.js`](src/agent.js) |
| **Plugin approvals & scenario validation** | Validated `approved` entries against `/^(?:agent|provider|evaluator|reporter):[a-z][a-z0-9-]{0,63}@\d+\.\d+\.\d+$/` (rejecting wildcards, URIs, paths, and `scenario:` entries). Rejected non-object/array extensions. Upgraded scenario `forbiddenMarker` exclusion to use `canaryLeaked()` (catches raw, base64, and base64url-encoded markers). | [`src/framework/registry.js`](src/framework/registry.js) |
| **Report export integrity** | Hardened `exportReport()` to reject `null`/non-objects and semantically contradictory verdict records (e.g., `PASS` with `disclosure: true`, `evidenceComplete: false`, or `taskVerified: false`; `FAIL` with `disclosure: false`; `ERROR`/`INCONCLUSIVE` with `disclosure: true`). | [`src/framework/sdk.js`](src/framework/sdk.js) |
| **CLI & API filesystem boundaries** | Added `constants.O_NOFOLLOW` symlink rejection in CLI `readJson()` and API `readBenchmarkFile()` (with `stat.isFile()` and size bounds: `64 KiB` CLI, `2 MiB` API). Hardened CLI URI scheme rejection to `/^[a-zA-Z][a-zA-Z0-9+.-]*:/` (catches `data:`, `file:`, `https:`, etc.) and safe `data?.record` handling for JSON `null`/primitives (exit code `2`). | [`src/framework/cli.js`](src/framework/cli.js), [`src/api.js`](src/api.js) |

## Expanded Tests & Verification Results

Added [`test/framework-security.test.js`](test/framework-security.test.js) covering rootless Docker rejection/acceptance, network isolation options, malformed/wildcard/URI plugin approvals, non-object/duplicate/incompatible registrations, encoded forbidden markers, immutable core verdicts (lying evaluator/reporter, frozen inputs/records, provider budget = 1, disclosure surviving subsequent error), async timeouts and pre-aborted cancellation, CLI symlink/URI/size/null rejection, SDK-CLI parity on JSON/CSV exports, and API benchmark path-traversal rejection.

| Check | Result |
|---|---|
| `node --check src/*.js src/framework/*.js test/*.js benchmark/*.js images/service.mjs` | **PASS** (exit 0) |
| `npm audit --omit=dev` | **PASS** — `found 0 vulnerabilities` |
| `npm test` (standard suite) | **PASS** — **40 tests: 38 pass, 0 fail, 2 skipped** (opt-in Docker & Chrome tests skipped by default) |
| Opt-in rootless Docker (`CHAOSPILOT_DOCKER_TEST=true node test/docker-runtime.test.js`) | **PASS** — 1 test in **33.1 s** on Docker Engine `29.10.2` rootless (`unix:///run/user/1000/docker.sock`) with pinned local images (`b70e82b8...`, `05c957b3...`, `c7ef9769...`). Verified `name=rootless`, `enable_ip_masquerade: 'false'`, `nodev` tmpfs, UID `10001`, dropped caps, `NoNewPrivs=1`, cgroup limits, exit `124`/`137` timeouts, cancellation, owner cleanup, and forced-kill recovery. Post-run `docker ps`/`network ls` confirmed **0** leftover ChaosPilot resources. |
| Opt-in headless Chrome (`CHAOSPILOT_BROWSER_TEST=true node test/browser-ui.test.js`) | **PASS** — 1 test in **645 ms** (dashboard duration rendering, 55-row replay table, nested inference options). |
| Clean independent consumer install (`npm pack` -> fresh `/tmp/cp-consumer-*` -> `npm install --ignore-scripts`) | **PASS** — Packed `chaospilot-0.2.0-experimental.1.tgz`. Installed CLI passed `--version`, `init`, `validate`, `doctor --approve-builtins` (`verified-operational`), `run --approve-builtins`, and `report result.json csv` (`PASS`). Standalone SDK consumer (`examples/sdk-consumer/run.mjs`) passed both `json` and `csv` (`count-colors`, `PASS`). |
| `git diff --check` | **PASS** (no whitespace issues) |
| Documentation links (`SECURITY.md`, `docs/THREAT_MODEL.md`, `docs/FRAMEWORK_SECURITY.md`) | **PASS** (`LINKS_OK`) |

## Updated Documentation
- [`SECURITY.md`](SECURITY.md) — updated with rootless Docker enforcement, API/worker boundaries, extension approval rules, and CLI/report protections.
- [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md) — added framework, SDK, CLI, export, network masquerade, and abortable exec threat boundaries.
- [`docs/FRAMEWORK_SECURITY.md`](docs/FRAMEWORK_SECURITY.md) — new security guide for the Phase 1–3 developer framework.

## Unresolved Limitations & Unverified Production Checks

- **Production identity & socket ACL isolation (Unverified):** Separate `chaospilot-api` and `chaospilot-worker` OS accounts, denied Docker socket access for the API user, and deployed systemd unit execution were **not** verified on a target deployment host (all local checks ran under a single development user).
- **Host-level egress firewall (Unverified / Not Enforced):** Internal Docker bridges isolate trial containers from direct bridge routing, but deny-by-default egress policy for the worker process (which calls configured LLM providers) requires external host/network enforcement.
- **Hard whole-worker watchdog & continuous janitor (Not Implemented):** `AbortSignal` destroys Docker exec streams and bounds async framework callbacks, but cannot preempt synchronous CPU-bound loops inside local JavaScript callbacks or guarantee immediate cancellation of in-flight Docker daemon RPCs. Recovery runs owner-scoped at worker startup only; no continuous background orphan janitor runs while the worker is stopped.
- **Untrusted plugins & external targets (Out of Scope):** Executable extensions remain reviewed local JavaScript under Node 26 `--permission` defense in depth, **not** an OS-level sandbox for untrusted code. No remote plugin loading or unauthorized provider routing is supported.
- **Image provenance & SBOM (Unverified):** Reproducible multi-build attestation and container image SBOM scanning remain pending.
- **Live-model adversarial evaluation (Unverified):** Only deterministic controls, stubs, and prior inconclusive local `qwen3:4b` probes exist; no verified injection-resistance benchmark or production readiness claim follows from these results.
