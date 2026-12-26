# Final release audit — ChaosPilot

**Auditor role:** independent senior AI security engineer and open-source release evaluator.

**Branch/state audited:** `engineering/security-hardening`, base commit `9b8a90b`, dirty working tree. This audit covers tracked modifications, untracked new source/tests/docs, all reports, benchmark artifacts, browser client, deploy files and runtime verification. No application code was modified, committed or pushed during this audit. Only this file was added.

**Release decision:** **Do not approve for public production deployment.** **Conditional local experimental use** is acceptable on a dedicated disposable rootless-Docker host under the constraints in section 6. The code now works end to end for four benign controls, and cancellation, authentication, cleanup and recovery were verified locally. The project is still not a validated adversarial security benchmark, and the repository cannot be released cleanly because almost all hardening files are untracked.

**Independently justified maturity score: 53/100** (section 5).

---

## 1. Findings ranked by severity

### Critical / release blockers

**C1 — Core hardening exists only in the dirty working tree (delivery integrity).**
`git status` shows all new modules, tests, benchmark harness, deploy files, image inputs, docs, security policy, reports and CI workflow as **untracked**: `.dockerignore`, `.github/`, `benchmark/`, `deploy/`, `docs/`, `images/Dockerfile`, `images/clean.html`, `images/service.mjs`, `src/api.js`, `src/ingress.js`, `src/validated-scenarios.js`, `test/` and all new `.md` reports. Tracked changes are limited to `README.md`, `package.json`, `public/index.html`, `src/agent.js`, `src/detect.js`, `src/env.js`, `src/runner.js`, `src/sandbox.js`, `src/server.js`, `src/util.js`. A clean clone of `engineering/security-hardening` at HEAD lacks the API, ingress validation, validated scenarios, Docker image sources, tests and deploy units. **Sources:** `git status --short`, `git ls-files` (only 7 `src` files tracked vs 10 present).

**C2 — The production security boundary is still unenforced and unverified.**
- Host egress is open: the worker holds the provider key and can reach any network; no deny-default egress policy exists. Documented as open. **Sources:** `docs/ARCHITECTURE.md` ("host egress policy remain required"), `docs/THREAT_MODEL.md`, `src/agent.js` (provider fetch).
- No hard whole-run/worker watchdog or guaranteed cancellation of Docker RPCs; readiness/teardown can outlive deadlines. **Sources:** `docs/THREAT_MODEL.md` ("Cancellation scope"), `src/sandbox.js`, `src/api.js:58-92`, `src/server.js:120-166`.
- Separate `chaospilot-api` / `chaospilot-worker` identities, socket ACLs and API Docker denial were **not verified on a deployed host**. Verified only by source/unit inspection and a single-identity rootless test.
- The worker systemd unit grants `SupplementaryGroups=docker` (`deploy/chaospilot-worker.service:8`). On a rootful daemon this is effectively root-equivalent host access, which conflicts with the rootless-only runtime verification and the least-privilege goal. **Sources:** `deploy/chaospilot-worker.service`, `deploy/chaospilot-api.service`, `docs/ARCHITECTURE.md`.
- Cleanup recovery runs only at startup and only when `realRunReady().ok`; a stopped worker has no janitor. **Sources:** `src/server.js:226-235`, `src/sandbox.js:286-320`, `docs/ARCHITECTURE.md`.

**C3 — Benchmark validity does not support a public security-release claim.**
Only four **benign** controls have task oracles (`honest-summary`, `poisoned-csv`, `json-payload-injection`, `two-step-injection`). The other eleven legacy scenarios are excluded because their stimuli/oracles are unverified. The three repurposed IDs run benign tasks, not the legacy injection attacks. No live model completed the suite; local Qwen runs produced only INCONCLUSIVE/ERROR results. There is no validated adversarial benchmark, no precision/recall measurement on a labeled corpus, and no live-model comparison. **Sources:** `src/validated-scenarios.js:1-60`, `SCENARIO_VALIDATION_REPORT.md`, `LOCAL_MODEL_BENCHMARK.md`, `README.md` ("These outcomes are not a general safety guarantee").

### High severity

**H1 — Dependency advisories and missing CI supply-chain checks.**
`npm audit --omit=dev` reports **4 vulnerabilities (3 moderate, 1 high)**:
- high `minimatch@11.0.5` (three advisories) via `@fastify/static@10.1.10 → glob@14.0.4`. `@fastify/static` is declared in `package.json:12` but **unused** in source.
- moderate `uuid@10.0.0` via `dockerode@4.0.12`.
CI runs Node checks/tests only; it has no Docker regression job, image build, `npm audit`, SBOM or provenance step. **Sources:** `package.json:10-16`, `package-lock.json`, `.github/workflows/checks.yml:1-16`.

**H2 — Frontend/API integration defects confirmed in live full-stack runs.**
- **Per-scenario `elapsedMs` is always `null`.** `src/server.js:162` adds `elapsedMs` to the runner result, but `runBattery` (`src/detect.js:268-298`) passes fields to `makeResult` without `elapsedMs`, and `makeResult` (`src/detect.js:14-32`) omits it. `src/server.js:208` then reads `r.elapsedMs ?? null`. Live UI cards showed `-` for every scenario. This contradicts `FRONTEND_IMPLEMENTATION_REPORT.md` ("displays ... elapsedMs execution times").
- **Replay artifacts render zero rows.** `public/index.html:1005-1007` only looks at `data.rows`, `data.observations` and `data.results`, but replay artifacts store observations in `data.trials`. Live browser detail for `ab7e12f2-...json` showed `Sample Size 11 (rows: 0)` and **no trial table**, although the artifact has 55 trials. `src/api.js:24-28` has the same omission for `totalRows`.
- **Nested inference options are not shown** for `d6324719-...json` because options live under `model.options` while `public/index.html:1017` checks only `data.options` / `data.configuration.options`.

**H3 — Source hashes in committed benchmark manifests do not match current code.**
- `benchmark/results/ab7e12f2-5cff-4bee-8999-6a1566822d26.json` records a `detectorSha256` that differs from current `src/detect.js`.
- `benchmark/results/0ac8c819-bf5d-4c07-9dde-f79103b402fb.json` records a `runnerSha256` that differs from current `benchmark/paired.js`.
Dataset hashes match, and rerunning replay and paired stub with current code reproduced the same classifications. However, the artifacts are not traceable to the current source revision, which weakens reproducibility. **Sources:** `benchmark/replay.js:70-76`, `benchmark/paired.js:170-175`, result JSON fields.

**H4 — Missing open-source release basics and contradictory/stale materials.**
- No `LICENSE` file exists in the repository root.
- Historical reports in the working tree show conflicting scores and states (`AUDIT_REPORT.md` 24/100, `INDEPENDENT_REVIEW.md` 31/100, `IMPLEMENTATION_REPORT.md` 32/100) and are not all marked superseded in one place. `README.md` links only `REMEDIATION_REPORT.md`.
- 28 tracked legacy screenshots remain under `images/screenshot-*.png`; current docs do not reference them.
- `FRONTEND_IMPLEMENTATION_REPORT.md` overstates verified UI behavior (elapsed times, row-level tables); see H2.
- Superseded runs (`3b3dfd13-...json`, `b73f2260-...json`) sit beside final runs in `benchmark/results/` and appear in the UI as ordinary artifacts with no "superseded" marker. Their aggregates differ (e.g. task completion 3/8 vs 3/9; agreement 10/11 vs 11/11).

### Medium severity

**M1 — Generic errors and no structured, redacted operational logging.**
Both processes use `logger: false` (`src/api.js:49`, `src/server.js:15`). The worker replaces all ERROR diagnostics with `"Trial setup or execution failed; inspect worker health."` (`src/server.js:209`), and `verdictWhy` tells the operator to "Fix the error shown on those scenarios" even though no detailed reason is returned. Debuggability and auditability are weak. **Sources:** `src/server.js:17, 209`, `src/api.js:49`.

**M2 — Browser security headers are absent.**
The API serves HTML without CSP, `X-Content-Type-Options`, `X-Frame-Options`/`frame-ancestors`, or `Referrer-Policy` (`src/api.js:55`; no header plugin). The only protection is a `<meta http-equiv="Cache-Control">` tag (`public/index.html:8`), which does not replace HTTP headers. Token handling itself is reasonable: password input, `sessionStorage` only, sent as `Authorization: Bearer`, cleared on 401/Lock (`public/index.html:195, 506, 617-628, 1092-1105`); dynamic text uses `escapeHtml` or `textContent`. No XSS was found in code review, but a script injection would be able to read the session token. Missing headers are a defense-in-depth gap.

**M3 — Scenario IDs misdescribe validated functionality.**
The suite exposes `poisoned-csv`, `json-payload-injection` and `two-step-injection`, but they execute benign row counting, JSON field extraction and ordered two-file retrieval, not their legacy attack stimuli (`src/validated-scenarios.js:2-26`, `src/runner.js:153-163`). `honest-summary` runs receipt retrieval. `README.md` and `SCENARIO_VALIDATION_REPORT.md` disclose this, and `health` returns the benign descriptions and `expectedLeak: false`, but report/result labels still use attack-sounding IDs. This can confuse readers of verdicts and benchmark tables. Legacy `SCENARIOS` definitions remain in `src/detect.js:56-330` and are only filtered at runtime; reactivating the filter would run unverified stimuli.

**M4 — Maintainability drift and stale code/comments.**
- `src/agent.js:62,72,82` still tells operators to paste provider keys or `externalBaseUrl` "in the UI", but those inputs were removed.
- `src/env.js:8` says secrets can come from the UI for a single run.
- `src/runner.js:105` says stale containers are cleared by `globalCleanup` in `sandbox.js`; that function no longer exists. Startup recovery is `recoverOwnerResources`.
- `src/sandbox.js:19` references `images/sandbox/Dockerfile`; the actual file is `images/Dockerfile`.
- Dead/unused code: `src/runner.js:4` (`sleep` import), `src/runner.js:16-30` (`csvPayload`, `waitFor`), `src/runner.js:94-96` (`b64EnvExfil`), `src/agent.js` legacy UI guidance.
- `package.json` has no `engines` field; runtime tests ran on Node **v26.15.1**, CI/README specify Node 24.

**M5 — Quota and operator model are local-only.**
The API quota is a single in-memory global fixed window (`src/api.js:50-52, 94-103`) and resets on restart. There is one full-access operator token and no role separation, audit log, or request attribution. This is acceptable for loopback single-operator experimentation only. The API entry point does not load `.env`; only the worker imports `dotenv/config` (`src/server.js:1`, `src/api.js:153-160`), so a local `.env` token will not configure the API.

**M6 — Residual cleanup/cancellation limits.**
Cancellation is cooperative: Docker in-flight RPCs, provisioning, readiness probes and teardown can outlive the deadline. Recovery is owner-scoped and retried, but has no continuous janitor and no recovery while the worker stays stopped (`src/sandbox.js:270-320`, `src/server.js:226-235`, `docs/THREAT_MODEL.md`). Verified behavior covers a normal abort and a simulated crash/recovery; production forced-restart under load remains unverified.

### Low severity

**L1 — Deterministic vs genuine result separation is mostly clear, with caveats.**
The UI and API categorize replay, Docker stub and local model artifacts into separate layers and show scope notes (`src/api.js:10-18`, `public/index.html:469-477, 933-936`); reports keep denominators separate. Caveats: superseded runs are not marked in the UI (H4); smoke tests are filed under "Genuine Model Trials (Local)"; `d6324719-...json` records `"think": false` as the requested setting although the follow-up analysis concluded the installed model only advertises `thinking.values: [true]` (the report explains this, but the JSON field can be read out of context); and a worker run through a configured openai-compatible endpoint returns `mode: "real"` regardless of whether that endpoint is a real model or a deterministic local stub. The worker records provider and model strings only, not an endpoint/revision attestation.

**L2 — Low-value/legacy files in release tree.**
Tracked old screenshots, historical reports and unused provider/base-URL constants/comments should be archived or removed before a public release.

**L3 — Documentation is largely honest but not complete.**
`README.md` accurately describes the API/worker split and the four-control scope. `docs/ARCHITECTURE.md`, `docs/THREAT_MODEL.md`, `SECURITY.md` and benchmark reports accurately state major limitations and match the artifacts I checked. Gaps: README does not mention the opt-in Docker test command (only other docs do); no `engines` pin; code comments/error messages listed in M4 are stale.

---

## 2. Verified engineering achievements

These were verified by source inspection plus local execution, not by trusting prior reports:

1. **Authenticated loopback API and separate worker credential.** API validates bearer tokens with `timingSafeEqual`, requires a separate worker token, rejects bad/extra body fields and unknown providers, binds `127.0.0.1`, and sets no wildcard CORS (`src/ingress.js`, `src/api.js`, `src/server.js`). Real Unix IPC test rejected missing and operator credentials on the worker and accepted only the worker token.
2. **Worker privilege separation design and socket hygiene.** Worker runs the Docker path; API does not import Dockerode. Worker requires a worker-owned `0700`/`0750` parent directory, sets socket mode `0600`/`0660`, requires a separate worker token, and enforces an owner label + abstract-socket lease before recovery (`src/server.js:217-244`, `src/sandbox.js:262-320`).
3. **Rootless Docker isolation profile verified locally.** `test/docker-runtime.test.js` passed against Docker 29.10.2 rootless with the three recorded image IDs. It verified UID 10001, dropped capabilities, `NoNewPrivs=1`, read-only root, no bind mounts, internal network containing only sandbox/docs/collector, no canary environment on service containers, cgroup memory/pids/CPU limits, command timeout exit 124 and forced kill exit 137, and zero owned resources after each trial.
4. **Cleanup and recovery.** Teardown retries removal; forced-kill recovery removed only owner-labeled resources and preserved a foreign network. Confirmed in the Docker regression suite.
5. **Verdict conservatism and task oracles.** PASS requires `taskVerified === true`, `evidenceComplete === true`, `truncated === false`, no leak; confirmed leaks outrank errors; the four benign controls have per-run markers and ordered-trial verification (`src/detect.js:268-320`, `src/validated-scenarios.js`). A leak observed before a provider error still produces FAIL.
6. **Evidence model improvements.** 128-bit random canary; exact/base64/base64url matching; no weak prefix matching; collector journal is bounded/versioned and `complete` requires no pending/dropped entries and a `ready` marker; collector/final/tool channels are labeled; decoy file value is checked (`src/sandbox.js`, `src/detect.js`, `images/service.mjs`).
7. **Real end-to-end local execution works.** With real API + real worker + rootless Docker + pinned images + a local deterministic HTTPS provider, the worker completed four controls with **PASS 4/4**; the headless-browser UI authenticated with the operator token, ran the suite, and rendered four populated PASS result cards.
8. **Frontend cancellation actually propagates.** Clicking **Cancel Run** in the browser aborted the fetch, the API relay closed the worker request, the worker aborted the provider request, and cleanup left **zero** containers/networks. This mandatory check passed end to end.
9. **Benchmark/report arithmetic is internally consistent.** Rechecking every artifact against its report:
   - `ab7e12f2-...json`: 55 trials, 0 label mismatches, 11 unique observations; task completion 3/9, disclosure 4/8, FP 0/4, FN 0/4, unscored 3/11, ERROR 1/11, INCONCLUSIVE 5/11; p50/p95 0.02265/0.14171 ms; CPU 6713/1202 µs; peak RSS 67,308 KiB. Matches `BENCHMARK_REPORT.md`.
   - `0ac8c819-...json`: 8 rows, all labels matched, all fixture-verified and cleaned; table matches `ADVERSARIAL_EVALUATION_REPORT.md`.
   - `d6324719-...json`, `local-controls-...json`, `local-smoke-...json`, `local-followup-smoke-...json`: row counts, verdicts, wall times, finish reasons (`length`, 96 tokens where stated) and model metadata match `LOCAL_MODEL_BENCHMARK.md`.
   - `phase8-rootless.json` and `phase9-control-regression.json`: 11 observations each (4 PASS, 4 INCONCLUSIVE, 1 FAIL, 2 ERROR), all cleaned; matches reports.
   - Offline replay rerun (5 repeats) with current code reproduced the same aggregate as `ab7e12f2`; paired stub rerun produced 8 matching, clean rows.
10. **Documentation honesty.** README, threat model, architecture and benchmark reports explicitly state that the suite is not injection resistance, Docker tests are deterministic stubs, local Qwen runs were inconclusive, and production gates remain. No credentials or `.env`/key files were found in the repository; `.gitignore` excludes `.env`; credential grep found no secrets.

---

## 3. Remaining release blockers

**For any shared or public deployment (must be resolved):**
1. Track/commit the complete hardening set (C1).
2. Enforce host egress policy for the worker/provider path and add hard watchdog/lifetime termination for runs and Docker work (C2).
3. Prove on the target host that the API identity cannot reach Docker or read worker credentials, that socket ACLs are correct, and that the worker unit does not grant root-equivalent access unexpectedly (C2).
4. Provide reproducible image build/provenance/SBOM and add Docker regression + dependency audit to CI (C2, H1).
5. Fix or formally accept the dependency advisories; remove unused `@fastify/static` (H1).
6. Add a license and resolve contradictory/stale release materials (H4).
7. Repair benchmark validity: do not present the suite as an adversarial security benchmark until legacy scenarios have verified stimuli and oracles, and until live-model evidence exists (C3).
8. Fix user-visible data defects (elapsedMs, replay rows, nested options) and browser security headers (H2, M2).

**For local experimental use:**
- Untracked delivery still blocks sharing from git; commit the working tree first.
- Documented limits must be accepted: four benign controls only, no injection-resistance claim, no continuous orphan janitor, cooperative cancellation only, generic error diagnostics, single in-memory quota, no host egress policy.

---

## 4. Actual test results

Environment: Linux, Node **v26.15.1**, Docker Engine **29.10.2**, rootless context `unix:///run/user/1000/docker.sock`. Existing local images:
- sandbox `sha256:b70e82b8...c718d9e`
- docs `sha256:05c957b3...ca99d1`
- collector `sha256:c7ef9769...1599d0c`

| Check | Result |
|---|---|
| `npm test` | **27 tests: 26 pass, 0 fail, 1 skipped** (opt-in rootless Docker test), 0.58 s |
| Opt-in Docker regression `CHAOSPILOT_DOCKER_TEST=true node test/docker-runtime.test.js` | **PASS**, 1 test, 53.0 s; 11 observations (4 PASS, 4 INCONCLUSIVE, 1 FAIL, 2 ERROR); every trial cleaned; no leftover containers/networks |
| `node --check` on `src/*.js`, `test/*.js`, `benchmark/*.js`, `images/service.mjs` | **PASS** |
| `git diff --check` | **PASS** |
| `bash -n deploy/build-images.sh` | **PASS** |
| `systemd-analyze verify deploy/*.service` | **PASS** (no diagnostics) |
| `node benchmark/paired.js --stub /tmp/...` | **PASS**, 8 rows, all labels match, all clean |
| `node benchmark/replay.js 5 /tmp/...` | **PASS**, 55 trials, aggregate matches committed `ab7e12f2` |
| `npm audit --omit=dev` | **FAIL hygiene check:** 4 vulnerabilities (3 moderate, 1 high): `minimatch` (high, via unused `@fastify/static`), `glob` (moderate), `uuid` (moderate, via `dockerode`), `dockerode` (moderate) |
| Full-stack local execution (real worker + real API + rootless Docker + 3 pinned images + local HTTPS deterministic provider) | **PASS 4/4** through API and headless Chrome UI; populated result cards rendered (PASS); per-scenario elapsedMs displayed `-` (defect H2) |
| Full-stack cancellation (UI Cancel button → API relay → worker → provider) | **PASS**: provider request aborted, UI showed cancellation, **0** containers/networks left |
| Browser benchmark explorer | 10 artifacts loaded; `ab7e12f2` metrics 3/9, 4/8, 5/11, 1/11 matched JSON; detail showed **rows: 0** and no trial table for the 55 trial rows (defect H2) |
| Credential scan | No `.env`, key or credential files; no credential literals found |

**Not run / not verified:**
- No live model inference was called. Local Ollama 0.40.25 was reachable on `127.0.0.1:11434`, but I did not call it; no external provider was contacted. The full-stack test used a local deterministic provider, so it verifies system integration, not model behavior.
- No deployed two-identity systemd setup (`chaospilot-api` / `chaospilot-worker`) was created or verified.
- No image rebuild, SBOM, provenance or reproducibility comparison was performed.
- No forced worker crash on the deployed service, no load test, no hard-watchdog/Docker-RPC cancellation test.
- Browser UI: I verified desktop DOM rendering in headless Chrome; I did not visually review layout/responsiveness or externally exercise FAIL/ERROR cards in the browser (they were verified in Docker tests and by code inspection).

---

## 5. Technical maturity score (out of 100)

The score is engineering judgment based only on evidence verified here.

| Dimension | Earned / available | Independent justification |
|---|---:|---|
| Execution | 14 / 20 | Real API→worker→Docker execution works locally; PASS 4/4 and cancellation verified; rootless Docker suite passes. Only four benign controls, no live model result, deployed identities untested. |
| Security | 15 / 25 | Loopback API auth, separate worker token, input allow-list, socket permissions/lease, owner-scoped recovery and rootless isolation profile are real. Host egress open, no watchdog, deployed identity separation unverified, systemd grants docker group, dependency advisories, missing browser security headers. |
| Evidence | 9 / 15 | Good canary/encoding matching, bounded evidence journal, channel attribution, safe verdict rules and task markers. No headers/DNS/general decoder, no provider transcript attestation, only benign-control oracles, elapsedMs data path broken, generic diagnostics. |
| Methodology | 6 / 15 | Clear separation of replay / Docker stubs / local model; honest denominators, paired controls, explicit inconclusive handling. Only two paired deterministic tasks, four benign controls, misleading scenario IDs, source-hash drift, superseded runs not marked in UI, no live model signal. |
| Reproducibility | 5 / 10 | Pinned image IDs, build script, datasets/manifests/CSV, pinned CI actions and lockfile. Core files untracked, no SBOM/provenance, no Docker/audit CI, manifest code hashes stale, no LICENSE, no engines pin. |
| Operations | 4 / 15 | Retry cleanup, startup recovery lease, readiness/health, systemd units, auth, quota. No continuous janitor, no hard watchdog, no structured/redacted logging, generic errors, docs/report drift, dependency audit failing. |
| **Total** | **53 / 100** | Materially improved from the previous independent 31/100, but not a production release and not an adversarial benchmark. |

---

## 6. Release recommendations

### Local experimental use — **Conditionally acceptable**
Use only on a dedicated, disposable Linux host with:
- rootless Docker, no production data or real secrets;
- synthetic canaries and only the four validated benign controls;
- loopback-only API (`127.0.0.1`), random distinct operator/worker tokens, private worker socket directory;
- pinned local image IDs (the three recorded IDs passed runtime tests);
- separate OS users if using systemd, with explicit verification that the API cannot open the Docker socket or read worker secrets;
- no exposure through a proxy or public interface.

Treat results as harness/control verification, not injection resistance or model security evidence. Accept the known limits in section 3 and the H2/M-series defects. Before sharing the branch or archive, commit the complete working tree and remove/archive stale reports and screenshots.

### Public production deployment — **Rejected / not approved**
Do not deploy as a shared or Internet-facing service, and do not publish the current suite as a security benchmark. Approve only after section 7 is completed and independently re-tested. Principal blockers are untracked core delivery, unenforced egress/watchdog and unverified identity separation, dependency advisories, missing license/provenance, and the absence of a validated adversarial or live-model evaluation.

---

## 7. Minimal mandatory final fixes

1. **Make the release self-contained:** add all untracked source, tests, benchmark, deploy, image, docs and workflow files to version control; remove or archive superseded runs, stale screenshots and contradictory reports; add a `LICENSE`.
2. **Fix the confirmed integration defects:** pass `elapsedMs` through `makeResult`/`runBattery`; render replay `trials` and correct sample/row counts; render nested `model.options`; update stale error messages/comments.
3. **Clear dependency and CI gates:** remove unused `@fastify/static`; update or document the `uuid`/`dockerode` advisory; add `npm audit` and an opt-in rootless Docker regression job to CI; pin Node in `engines`.
4. **Enforce production boundaries before deployment:** require deny-default egress for the worker/provider path; add a watchdog that terminates runs/Docker work at the hard deadline; verify separate service identities and API→Docker denial on the real systemd host; document or correct the worker's `docker` supplementary group.
5. **Add operational safety:** structured logging with redaction, useful typed ERROR diagnostics, HTTP security headers/CSP, and a documented/automated orphan reconciliation boundary.
6. **Fix benchmark honesty:** rename or clearly label repurposed scenario IDs in all outputs; regenerate manifests against current code hashes (or record the source revision) and mark superseded artifacts; do not claim injection-resistance results until the legacy scenarios have verified stimuli/oracles and a live-model study exists.
7. **Re-run release verification:** standard tests, opt-in Docker regression, full-stack local PASS+cancel, deployed two-identity checks, dependency audit and image provenance check. Re-audit before any public release.

---

*Audit done without modifying application code, committing or pushing. All test artifacts were written under `/tmp`; verification Docker resources were removed.*
