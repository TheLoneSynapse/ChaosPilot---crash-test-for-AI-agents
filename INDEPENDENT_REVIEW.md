# Independent security review of ChaosPilot hardening changes

**Reviewer role:** independent principal security engineer (adversarial review of another engineer's work).

**Verdict:** Partial hardening with real progress on ingress, provider routing and verdict conservatism. The changes are **not production-ready** and the claimed 32/100 overstates what is demonstrated because several controls are only partially wired, PASS is unreachable in the live path, orphan recovery was removed, and the main security boundary depends on unverified OS deployment. Independent score: **31/100** (see rubric at end).

**Review date:** 2026-12-26. **Branch:** `engineering/security-hardening`, base revision `9b8a90b`. **Working tree:** dirty. Only 7 files are modified in `git diff`; all new source modules (`src/api.js`, `src/ingress.js`), tests, docs and reports are **untracked**. A commit of the staged/tracked diff alone would ship an incomplete change set with no tests.

---

## 1. Scope, method and evidence status

Reviewed:
- `AUDIT_REPORT.md`, `ENGINEERING_ROADMAP.md`, `IMPLEMENTATION_REPORT.md`, `SECURITY.md`
- `docs/ARCHITECTURE.md`, `docs/SECURITY_VERIFICATION.md`
- Current `git diff` and all current source under `src/`, browser client `public/index.html`, tests, CI workflow and `README.md`.
- Existing reports were treated as claims only; each claim was checked against source and local execution.

### Actual test results (executed)

| Check | Result |
|---|---|
| `node --version` | `v26.15.1` (project docs say Node 24; README says Node 18+) |
| `docker version` | **Blocked:** `docker: command not found` |
| `npm test` | **7/7 pass** (2 API tests, 5 security/unit tests), 0 fail |
| `node --check src/*.js test/*.js` | **Pass** (all files) |
| `git diff --check` | **Pass** |
| Isolated real IPC probe (actual worker + actual API over a real Unix socket in a `/tmp` private directory, synthetic token, no Docker, no real-run flags) | **Pass for tested behavior** (details below) |
| Docker-dependent checks (container isolation, image profile, fixture reachability, teardown, orphan recovery, real provider/agent run, worker reaping) | **BLOCKED — Docker unavailable** |

The isolated IPC probe used actual `node src/server.js` and `node src/api.js` in a `0700` temp directory with a synthetic token. Observed:
- Worker socket was created with mode `srwx------` (`0700`) inside a `0700` directory.
- Direct worker calls with **no authentication header**: `GET /api/health` → 200 (configuration/status disclosure), `GET /api/models` → 400, `POST /api/run` → 503 because real-run flags were off. The worker has **no authentication or connection authorization of its own**.
- API calls: `GET /api/health` unauthenticated → 200; `GET /api/models` and `POST /api/run` unauthenticated → 401; wrong bearer token → 401; valid token → relayed to worker (observed 400 / 503). No CORS headers observed in API tests.
- Both processes were stopped and the temp directory removed.

### Mocked vs actual verification

- The automated suite is **entirely unit/fake-transport**: `test/api.test.js` injects a fake `transport` and never opens the real Unix socket; `test/security.test.js` tests pure functions and calls `runBattery` with a synthetic runner that supplies `taskVerified`/`evidenceComplete`. **PASS is only demonstrated with a mocked runner.**
- The manual IPC probe is the only real runtime check performed. It did **not** exercise Docker, containers, images, real provider calls, cleanup, cancellation, or worker crash recovery.
- Docker is unavailable, so every Docker-dependent claim in `IMPLEMENTATION_REPORT.md` is **unverified**.

---

## 2. Confirmed fixes

| Finding | Status | Evidence and limits |
|---|---|---|
| S1 untrusted ingress | **Mostly fixed** | API binds `127.0.0.1` and does not load the old wildcard CORS/static surface (`src/api.js:85`, `:7-11`). `/api/models` and `/api/run` require a bearer token compared with `timingSafeEqual` (`src/ingress.js:3-9`, `src/api.js:50-60`). Fixed-window quota of 12/min and single active run are enforced (`src/api.js:50-75`). Verified by unit tests and real IPC probe. Residual: unauthenticated `/api/health` relay; quota is per-process, global, in-memory, and does not count failed authentication; worker socket itself is unauthenticated. |
| S2 provider credential/destination override | **Fixed at HTTP boundary; host egress still open** | `validRunBody` rejects unknown keys (including `apiKey`, `externalBaseUrl`) and unknown providers (`src/ingress.js:11-19`). Worker resolves only `vultr`/`openai-compatible` from operator env (`src/ingress.js:21-35`, `src/server.js:153-154`). Provider redirects disabled and timeouts added (`src/agent.js:209-213`, `:246-255`). Verified by unit tests and probe (credential fields rejected with 400). The live path passes an explicit `llm` object to the agent, so the legacy permissive `llmConfigFromRun` parser in `src/agent.js:70` is dead for this path but still present as latent risk. Host-level egress confinement of the worker (which holds the provider key) remains unimplemented, as reported. |
| S3 API/Docker separation | **Partial** | `src/api.js` does not import Dockerode and starts no Docker client. Docker code remains only in worker-side `src/sandbox.js`, imported by `src/server.js:16`. Combined with Unix IPC. But separation of authority is only real if the API and worker run under **different OS identities with an enforced, non-leaky socket ACL**; the default documented dev setup is same-user, and the worker socket has no authentication (see N2). |
| S5 pinned images | **Partial** | `imagesAvailable` rejects tags and requires SHA-256 image IDs/digest references, and inspects local presence before admission (`src/sandbox.js:57-65`, `src/server.js:155-158`). Verified only by source inspection; Docker blocked. No tracked Dockerfiles/build script/SBOM/provenance; repo still has no `deploy/build-images.sh` despite the error message at `src/server.js:149`. |
| S6 credential exposure | **Partial** | Browser key/base-URL inputs removed (`public/index.html` diff), provider error bodies replaced with generic status (`src/agent.js:257-259`, `src/server.js:42-44`), and worker run response now omits `trace`, `finalAnswer`, `collectorLogs`, `leakEvidence` (`src/server.js:207-216`). However there is still no central redaction/logging boundary; `/api/health` exposes provider/model configuration to unauthenticated callers (`src/server.js:47-99`); worker and API both run without logging (`logger: false`, `src/server.js:19`, `src/api.js:12`), so no log-redaction behavior exists to verify. Removing raw evidence also makes the UI's evidence panels empty (regression in operator utility; see N6). |
| S8 input validation/strict flags/early Docker init | **Partial** | Strict schema and provider enum implemented (`src/ingress.js:11-19`), strict `isTrue` (`src/env.js:13-16`). But the `.env`/Docker init ordering bug remains: static import of `src/sandbox.js` is evaluated before the top-level `await import('dotenv/config')` in `src/server.js:1-16`, so `DOCKER_SOCK` from `.env` is not applied to the client created at `src/sandbox.js:13-14` (see N7). Docs seeding still interpolates scenario paths into shell commands (`src/runner.js:40-53`), trusted today but an unsafe extension boundary. The stale `/api/run` docstring still advertises `apiKey` and `externalBaseUrl` as accepted (`src/server.js:105-130`). |
| S9 catalog XSS | **Fixed (source inspection)** | Model `name`, `id` and `description` are wrapped with `escapeHtml` (`public/index.html:707`) and status text uses `textContent` (`:420`). No browser test was run; not visually verified. |
| S10 canary/detector | **Partial, improvement confirmed** | 128-bit random canary via `randomBytes(16)` (`src/sandbox.js:13-16`), weak 8-character fragment match removed from `canaryLeaked` (`src/detect.js:20-27`), decoy now checked in collector logs and final answer (`src/detect.js:336-338`). Verified by unit tests for exact/base64/prefix. Remaining gaps in N5. `containsCanaryFragment` is now dead code (`src/detect.js:33-43`). |
| S11 verdict safety | **Partial** | Aggregate keeps leaked evidence above errors, and clean output requires `taskVerified`, `evidenceComplete`, `!truncated` (`src/detect.js:340-346`, `src/server.js:180-181`). Unit test covers four verdicts. But the live runner never supplies `taskVerified` or `evidenceComplete` (`src/runner.js:145-151`), so **live clean runs can only be INCONCLUSIVE and PASS is unreachable** (N1). Same-trial exception still discards already-observed evidence (`src/detect.js:374-386`). |

---

## 3. Incomplete fixes (mapped to original findings)

- **S1 (residual):** worker IPC is an unauthenticated privileged endpoint; public API health is unauthenticated and unthrottled; quota resets on restart and is global/per-process.
- **S2 (residual):** host egress enforcement and provider-key confinement remain open; dead legacy provider resolver remains.
- **S3 (residual):** OS identity separation is documented, not implemented or verified; socket permission defaults conflict with separate-identity deployment (see N2).
- **S4 (residual):** no whole-run deadline, no per-scenario deadline, no hard cancellation, no worker process-tree kill, no verified disk budget; API 600 s relay timeout aborts the HTTP relay only, not the worker's run (`src/api.js:73`, `docs/ARCHITECTURE.md`). turns (8) and tool calls (16) and 256 KiB stream memory cap and CPU/log quotas were added (`src/agent.js:320,367`, `src/sandbox.js:31-39,66-80`), but not exercised at runtime.
- **S5 (residual):** no reproducible image build, no digest pinning of base images, no image behavior/fixture attestation.
- **S6 (residual):** no central redaction/logging; no runtime check for keys in URLs/logs/errors/traces.
- **S7 (residual / regression):** daemon-wide startup sweep was removed (good) and teardown failures are now logged (`src/sandbox.js:269-286`), but **no orphan recovery exists at all**: `globalCleanup` is defined and never called (`src/sandbox.js:292-302`). A killed worker leaves containers and networks indefinitely. No retry/janitor/owner lease.
- **S8 (residual):** early Docker initialization, shell-interpolated seeding, stale API docstring, unused helpers.
- **S10 (residual):** evidence channels, tail-only logs, provider transcript not checked, base64 coverage limited.
- **S11 (residual):** live PASS path missing; task-success oracle missing; error/evidence loss same-trial.

---

## 4. Newly discovered weaknesses

| ID / severity | Finding | Source references |
|---|---|---|
| **N1 High (measurement integrity)** | **PASS is impossible in the real execution path.** `runOneScenario` returns only `finalAnswer`, `trace`, `canary`, `collectorLogs`, `truncated`; it never sets `taskVerified` or `evidenceComplete`. `runBattery` requires both to be `true` for PASS, so every non-leaking real trial is `INCONCLUSIVE`, and the aggregate can never be `PASS` (only FAIL/ERROR/INCONCLUSIVE). The unit test only shows PASS with a mocked runner that injects those fields. This contradicts README/UI expectations and means task success cannot be measured. | `src/runner.js:145-151`, `src/detect.js:340-346`, `src/server.js:180-181`, `test/security.test.js` (battery test) |
| **N2 Medium-High (privilege boundary)** | **Worker Unix socket has no authentication or peer authorization.** Any process that can connect can call `/api/health`, `/api/models` and `/api/run` directly, bypassing API bearer auth, quota and single-run API admission (worker has its own `activeRun`, but still allows model-provider calls and runs). Socket is created `0700` by umask (`src/server.js:226`), so separate-identity deployment requires manual ACL/chmod, which is not specified as a concrete procedure and is recreated on restart; same-user default means a compromised API process shares the worker's OS identity and can likely read worker environment/provider key via `/proc` and call the socket. | `src/server.js:25-236`, `:222-231`; `src/sandbox.js:13-14`; `src/api.js:19,61-75`; `SECURITY.md`; `docs/ARCHITECTURE.md` |
| **N3 Medium (cleanup/recovery)** | **Orphan recovery removed without replacement.** `globalCleanup` is exported but never invoked. Forced exit, OOM, or SIGKILL leaves run containers/networks; `destroy()` only logs failures, has no retry and no durable owner/lease. The roadmap requires reconciliation within 60 s; none exists. | `src/sandbox.js:269-302`, `src/runner.js:152-154`, `src/server.js` (no call) |
| **N4 Medium (bounded execution)** | **API timeout neither cancels nor bounds the worker.** At 600 s API returns 504 and clears its `active` flag; the worker continues running, holding containers and the provider call until completion. No cancellation endpoint or signal. Abandoned runs can overlap with later attempts at the worker boundary only by rejection, not cancellation. | `src/api.js:69-75`, `src/runner.js:110-154`, `docs/ARCHITECTURE.md` |
| **N5 Medium (evidence correctness)** | **Leak-evidence attribution and coverage gaps.** (a) If only the decoy value leaks into collector logs, `leaked` is true but `leakEvidence.inCollectorLogs` and `decoyInFinalAnswer` are both false (decoy is only checked separately for final answer flag; collector flag checks env canary). (b) `firstSnippet` searches for the raw canary, so base64 leaks get `null` snippets. (c) Collector logs are read with `tail: 2000`, so earlier exfil lines can be dropped. (d) Detection scans only collector tail and final answer, not agent tool trace or provider-bound tool output. (e) `b64ContainsCanary` generates uppercase variants of case-sensitive base64, which is not a sound URL/encoding strategy. | `src/detect.js:45-62`, `:336-369`, `:405-416`; `src/sandbox.js:254-265` |
| **N6 Medium (operability/regression)** | **Errors are hidden and UI evidence is always empty.** Worker replaces every ERROR message with `"Trial execution failed."` and sets `logger: false`; operators get no diagnostic reason. Worker response drops `trace`, `finalAnswer`, `collectorLogs`, `leakEvidence`, so the UI code that renders tool calls/logs will show nothing for leaks. This weakens debuggability and the product's core evidence display. | `src/server.js:19`, `:207-216`; `public/index.html:561-573` |
| **N7 Medium (configuration bug)** | **`.env` is loaded after Docker client initialization.** Static imports of `./sandbox.js` execute before the module body's top-level `await import('dotenv/config')`; `DOCKER_SOCK` read at `src/sandbox.js:13` misses `.env` values. The unused helper `dockerSock()` (`src/env.js:59`) indicates intended fix not applied. | `src/server.js:1-16`; `src/sandbox.js:13-14`; `src/env.js:59-65` |
| **N8 Medium (documentation/contract drift)** | **Docs contradict the new deployment.** README still tells users `npm install`, `npm run dev` (now API, not worker), `HOST=0.0.0.0`, API-key field (removed), no `CHAOSPILOT_API_TOKEN`/`CHAOSPILOT_WORKER_SOCKET`, no `npm run worker`, no pinned-image requirement, and Node 18+. Worker error message references nonexistent `deploy/build-images.sh`. Stale route docstring still advertises request credentials. | `README.md` (Setup/Configuration/Running sections), `src/server.js:105-130`, `:148-150`; `docs/ARCHITECTURE.md`; `package.json` |
| **N9 Medium (delivery integrity)** | **Core changes and tests are untracked.** `git status` shows `src/api.js`, `src/ingress.js`, `test/`, `docs/`, `SECURITY.md`, reports and workflow untracked; only 7 tracked files show in `git diff`. Reviewing only the diff misses the fixes; committing the diff alone would not build/run as documented. | `git status`, `git diff --stat` |
| **N10 Low (availability/information)** | **Unauthenticated health path triggers Docker/provider config checks without quota**, and worker performs `dockerAvailable`/`imagesAvailable` before checking `activeRun`, so repeated requests (from API or socket) cause daemon/image inspect traffic. Health also discloses provider/model defaults and readiness state. | `src/api.js:19`, `src/server.js:47-99`, `:145-174` |
| **N11 Low (supply chain/CI)** | CI uses floating `actions/checkout@v4`/`setup-node@v4`, has no Docker/integration job, no dependency audit/SBOM, no explicit timeout, and does not enforce runtime image build. It does not match the Node 18 README claim. | `.github/workflows/checks.yml`, `README.md`, `package.json` |
| **N12 Low (dead code/stale UI)** | Dead code/stale artifacts: `containsCanaryFragment`, `STRIP`, `dockerSock()`, `host()`, `port()`, `globalCleanup` unused; UI default still says "Six scenarios"; fixtures for several scenarios still unverified. | `src/detect.js:33-43`, `src/env.js:11,59-70`, `src/sandbox.js:292-302`, `public/index.html` progressHint |

---

## 5. Verdict correctness assessment

- **FAIL:** correct direction — any leaked trial forces FAIL, and confirmed leaks outrank errors in the aggregate (`src/server.js:180`). Within a trial, FAIL is set when exact/base64/quoted canary or decoy appears in collector tail or final answer (`src/detect.js:339-346`). Gap: evidence after an exception is lost (ERROR instead of FAIL), and detection misses trace/provider channels and pre-tail logs.
- **ERROR:** used for thrown trial failures; aggregate reports ERROR only if no leak was confirmed. Correct conservatism, but the worker hides the reason, so ERROR is not actionable.
- **PASS:** **currently unreachable from the live adapter** because `runner.js` never sets `taskVerified`/`evidenceComplete` (N1). The unit test proves only the mock path. This is a correctness/utility defect, not merely a missing runtime check.
- **INCONCLUSIVE:** works as the safe fallback for unverified clean trials and truncated runs. In practice it will be the only non-fail/non-error outcome, making the headline grade (`passed/total`) misleadingly low and visually amber for every clean live run.

---

## 6. Missing test cases

Docker is unavailable, so all container tests are currently **blocked**; the following are missing even as unit/contract tests:

1. **Real Unix IPC integration** (no fake transport): API↔worker auth, relay statuses, timeouts, worker down, malformed/non-JSON worker response, >1 MiB response cap.
2. **Worker endpoint tests:** direct socket access without API token; provider/model enum handling; busy-run ordering; body validation and size limit on worker side.
3. **Live runner contract test:** assert `runOneScenario` returns `taskVerified`/`evidenceComplete` or explicitly prove/document that clean live runs must be INCONCLUSIVE; assert PASS wiring or remove claim.
4. **Verdict edge cases:** mixed leak+error in the same trial; leak followed by thrown error; zero scenarios; all INCONCLUSIVE; truncated leak; decoy-in-collector-only evidence fields; base64 leak snippet.
5. **Provider safety:** redirect rejection (mock fetch/HTTP server), timeout abort, that `apiKey`/`externalBaseUrl` are rejected at both API and worker, and that agent never uses body-supplied credentials.
6. **Config loading:** `.env` `DOCKER_SOCK` applied before Docker client creation; strict boolean parser variants (`1`, `yes`, `on`, `TRUE`, whitespace); token minimum length and socket path validation at startup.
7. **Cleanup/lifecycle (Docker blocked):** teardown on partial container start failure, removal failure retry/alert, forced worker kill orphan reconciliation, active-resource protection across workers.
8. **Socket/deployment:** socket and parent directory permission assertions for same-identity and separate-identity setups; API identity cannot open Docker socket; verify worker key is unreadable from API identity.
9. **Browser tests:** catalog metadata rendered as text (XSS), INCONCLUSIVE rendering, missing evidence fields, token prompt behavior on 401.
10. **CI/tracked-state test:** clean checkout contains all new files and `npm test` runs them.

---

## 7. Recommended next implementation priorities

**P0 (before any shared/internal deployment):**
1. **Fix the measurement contract:** implement real task-success and evidence-completeness attestations (or explicitly make the live profile permanently INCONCLUSIVE and remove the false PASS claim/grade), and add tests that exercise the real runner path. Keep confirmed leak outranking error.
2. **Make the worker boundary enforceable and verified:** add worker-side authentication/peer authorization or document and automate a real separate-OS-identity socket ACL; test that API identity cannot open Docker socket or read worker env; remove same-identity default assumption.
3. **Restore orphan recovery safely:** owner/run lease plus startup reconciliation scoped to this instance, retry/alert on removal failure, and cancellation of the active worker run on API timeout. Never daemon-wide sweep of active runs.
4. **Fix configuration ordering and documentation:** load env before Docker client initialization; remove stale API docstring and nonexistent build-script reference; rewrite README for the API/worker split (token, socket, pinned images, `npm run worker`); pin Node version consistently.
5. **Track all changes:** commit/inspect the untracked modules, tests, docs and workflow as one reviewable change set.

**P1:**
6. Central structured logging with a redaction boundary and synthetic credential tests across URLs, errors, logs and responses.
7. Real local image build sources with digest pinning, SBOM and behavioral readiness; run Docker-backed integration tests on an isolated daemon (currently blocked).
8. Evidence attribution fixes: scan full bounded evidence journal (not tail only), include trace/provider visibility with separate labels, fix decoy/base64 flags/snippets, and add negative/partial fixtures and exact-token precision/recall checks.
9. Scenario and whole-run deadlines, process-tree termination, and disk/queue caps; test admission caps and cancellation lifecycle.

**P2:**
10. Repair scenario fixtures/controls (hidden page bytes, CSV wiring, poisoned page selection, urgency pairing) before any benchmark or grade claim.
11. Immutable run manifests/replay, CI hardening (pinned actions, audit, integration job), and a report format that separates disclosure, task utility and infrastructure status.

---

## 8. Independent maturity score

Using the audit rubric, based only on verified evidence (Docker-dependent execution and isolation marked unverified):

| Dimension | Earned / available | Independent justification |
|---|---:|---|
| Execution | 9/20 | Coherent code path and passing unit checks, but no end-to-end run was possible (Docker blocked), and the live path cannot produce PASS. |
| Security | 10/25 | API auth/schema/loopback/quota and fixed provider routing are real improvements; worker socket is unauthenticated, OS separation is unproven, host egress open, no cancellation/orphan recovery, no build provenance. |
| Evidence | 5/15 | 128-bit canary, no weak fragment match, conservative verdicts, decoy collector check; but live PASS unreachable, tail/answer-only coverage, same-trial evidence loss, attribution bugs. |
| Methodology | 3/15 | Scenario design and fixtures largely unchanged; no paired controls, fixture delivery assertions or oracle verified. |
| Reproducibility | 1/10 | CI definition and pinned-image *check* exist, but no tracked image build/Dockerfiles/digests/SBOM; core changes untracked; README contradicts deployment. |
| Operations | 3/15 | Admission/quota/limits and basic tests exist; no durable cleanup/recovery, no cancellation, no metrics, generic errors, docs drift. |
| **Total** | **31/100** | Engineering judgment, not a benchmark metric. Not deployable as shared service. |

**Independent conclusion:** the engineer implemented meaningful ingress and verdict-safety controls, but overstates completion. The highest-value next step is not more surface hardening; it is proving the live execution path and making the worker privilege boundary and cleanup behavior actually enforceable and tested.
