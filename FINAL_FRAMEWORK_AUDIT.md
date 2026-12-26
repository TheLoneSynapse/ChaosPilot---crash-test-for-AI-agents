# FINAL_FRAMEWORK_AUDIT

**Evaluation date:** 2026-12-26

**Branch:** `engineering/framework-phase-1` (working tree, base `2ab9879`; 35 untracked framework files; uncommitted)

**Evaluator role:** Independent principal software engineer, security researcher, open-source maintainer, and critical technical recruiter

**Question:** Is ChaosPilot a credible, reusable developer framework suitable for an experimental open-source release?

**Scope and constraints:** I reviewed tracked and untracked implementation files, documentation, examples, tests, CI, package contents, and benchmark artifacts. I ran the package in a clean consumer project, ran the documented quick start and examples, ran strict TypeScript checking, standard tests, rootless Docker tests, browser regression tests, dependency audits, credential scans, and benchmark integrity checks. I did not call external inference providers, did not call Ollama, did not modify application code, did not commit, did not push, and did not publish anything. The only file I created is this report.

**Environment:** Linux; Node.js `v26.15.1`; npm `12.2.3`; rootless Docker Engine `29.10.2` (`/run/user/1000/docker.sock`, `name=rootless`); Chrome `159.0.8154.112`; TypeScript `5.9.3` installed only in a temporary consumer project. No Node 24 runtime was available on this host.

---

## 1. Executive verdict

ChaosPilot's new fixture SDK, CLI, and approval-gated extension model are **real, working, and mostly well designed for a local synthetic fixture profile**. The clean consumer install, quick start, JavaScript and TypeScript examples, CLI flows, strict type check, standard tests, rootless Docker regression, and Chrome regression all passed. I found **no critical security vulnerability and no path inside the framework contract that bypasses core verdict enforcement**.

It is **not yet ready for a public GitHub experimental release as-is**. The release blockers are packaging, CI, and documentation accuracy, not the core idea:

1. The packed fixture package declares the full Docker/API/LLM application dependencies (`fastify`, `dockerode`, `openai`, `dotenv`), pulling **117 packages / 68 MB** into a consumer project for code that imports **zero** npm dependencies. A clean offline install fails, despite the README claiming no external network is required.
2. Hosted CI runs Node 24 and therefore **silently skips every executable framework test** (Node 26 permission profile, approval enforcement, SDK runtime, CLI execution, verdict immutability). CI also does not run TypeScript checking, a clean package-consumer smoke test, or documentation link checks.
3. The README overstates the quick start ("no external network required"; says Node 26 is "recommended" when it is **required** for `run`). Release documentation is stale: `docs/RELEASE_READINESS.md` still says no license is applied, no package version was changed, and lists an obsolete 86-path inventory. `CHANGELOG.md` has no framework/SDK/CLI entry. The CLI returns exit code **3** for symlink inputs while the docs state exit code **2**. The installed tarball has **60 broken relative links out of 76** because its README/CHANGELOG/docs reference files not included in the package.

**Overall score: 66 / 100 (≈ 6.6 / 10).** This is a credible local experimental developer fixture framework with strong security intent and working examples, held back by release engineering and documentation polish.

---

## 2. Scores

| # | Category | Score /10 | Justification |
|---|---|---:|---|
| 1 | Technical architecture | 7 | Clean separation of SDK/registry/orchestrator/CLI, reuses the core detector, frozen records, no coupling to Docker/API. Package manifest couples app dependencies to a fixture-only artifact. |
| 2 | Engineering quality | 7 | Small, readable modules; strong input validation; good security tests; careful error/verdict handling. CI coverage gaps, stale core messages/comments, inconsistent register error types, and a symlink exit-code mismatch remain. |
| 3 | Developer usability | 7 | Documented quick start works end to end; examples run; JSON/CSV output; strict TypeScript declarations pass. Install bloat/network need, Node 26 wording, broken links inside the tarball, and unclear `run` without permission reduce usability. |
| 4 | Security maturity | 7 | For reviewed local fixtures: exact-version approvals, empty-env + Node permission profile, network denial, frozen inputs/records, core-only verdicts, one-call provider budget, CLI/API file boundaries, rootless Docker enforcement. Not a sandbox for untrusted code; synchronous loops are not preemptible; exported records are not attested. |
| 5 | Documentation | 6 | Extensive, honest, internally linked in the repository (350/350 relative links valid), clear security boundaries. Several material accuracy defects: README network/Node claims, stale release readiness, missing changelog entry, symlink exit-code docs, broken links in packed docs. |
| 6 | Originality | 6 | Coherent local plugin fixture model with immutable core verdicts and explicit approvals; honest reuse of a deterministic canary oracle and Docker isolation. Incremental rather than novel research; practical niche is real. |
| 7 | Reproducibility | 6 | Deterministic tests pass; pinned Docker images and unchanged historical benchmark artifacts; rootless Docker and Chrome regressions pass on demand. Consumer install resolves dependencies from the public registry without a lockfile; executable and browser tests are not run in hosted CI; Node 24 behavior was not executed here. |
| 8 | Open-source release readiness | 5 | Working code, Apache-2.0 license, attribution, examples, reports, and CI exist. Uncommitted branch, unchanged version, stale release docs, package dependency bloat, CI blind spots, and broken tarball links block immediate public release. |
| 9 | Internship portfolio value | 8 | Strong demonstration of threat modeling, immutable verdict design, approval enforcement, Node permission constraints, Docker isolation testing, strict TypeScript declarations, and honest limitations. Release polish gaps and uncommitted work keep it below top marks. |

**Overall:** 59 / 90 = **65.6% → 66 / 100**. This is a release evaluation, not a certification. It is conditional on the fixes in Section 8.

---

## 3. Approval decisions

| Decision | Result | Conditions / reasons |
|---|---|---|
| **Local experimental developer use** | **APPROVED** | Use on a disposable local host/workstation with Node 26 for executable fixtures, `--permission`, empty environment, reviewed local extensions only, and no real secrets or production data. Do not treat exported records as signed or independently attested evidence. Do not run untrusted plugins through this profile. |
| **Public GitHub experimental release** | **NOT APPROVED AS-IS — conditional approval after mandatory fixes** | Approve only after the minimal fixes in Section 8: dependency/package split, Node 26 + consumer + TypeScript CI, truthful README/release/changelog docs, CLI symlink exit-code consistency, and self-contained package docs. The framework core itself is credible enough for an experimental public release once those release-engineering defects are fixed and the branch is committed/versioned. |
| **Production deployment** | **REJECTED** | Explicitly out of scope. Production gates remain unverified: separate API/worker OS identities and socket ACL denial, host-level deny-by-default egress, hard whole-worker/Docker-RPC watchdog, continuous orphan janitor, image SBOM/provenance, and untrusted extension isolation. Fixture results and deterministic stubs are not production security evidence. |

---

## 4. Mandatory verification: actual results

### 4.1 Standard tests, syntax, audit

| Check | Observed result |
|---|---|
| `npm test` | **PASS** — 40 tests: 38 pass, 0 fail, 2 skipped (opt-in Docker and Chrome), 734 ms, Node v26.15.1. |
| `node --check` on `src/*.js`, `src/framework/*.js`, `test/*.js`, `benchmark/*.js`, `images/service.mjs`, `examples/*.mjs` | **PASS** (exit 0). |
| `git diff --check` | **PASS** — no whitespace errors. |
| `npm audit --omit=dev` | **PASS** — 0 vulnerabilities. |
| `npm audit` (all dependencies) | **PASS** — 0 vulnerabilities. |
| Repository Markdown link check | **PASS** — 36 Markdown files, 350 relative links, 0 broken. |
| Credential/data-exposure scan | **PASS** — no `.env`, key, PEM, or high-signal token matches. Hidden dirs `.agents`, `.aws`, `.codex` are empty; ignored `.freebuff/project-id` is the only ignored non-dependency file. `.gitignore` excludes `node_modules/`, `.env`, logs, coverage, `.DS_Store`, `.freebuff/`, `*.gz`. |

### 4.2 Clean consumer package install and quick start (exact documented flow)

| Step | Observed result |
|---|---|
| `npm pack --pack-destination /tmp/...` | **PASS** — tarball `chaospilot-0.2.0-experimental.1.tgz`, 16 files, 23,100 bytes. |
| Tarball contents | `package.json`, `README.md`, `CHANGELOG.md`, `LICENSE`, `src/detect.js`, `src/framework/{sdk.js,sdk.d.ts,index.js,registry.js,cli.js}`, `examples/sdk-consumer/{run.mjs,typescript-example.mts,typecheck.mts}`, `docs/{SDK_REFERENCE,CLI_REFERENCE,THIRD_PARTY_ATTRIBUTION}.md`. |
| `npm install --ignore-scripts ./chaospilot-0.2.0-experimental.1.tgz` | **PASS** — installed; added **117 packages**, 68 MB `node_modules`; audit 0 vulnerabilities. |
| Offline install with empty npm cache | **FAIL / ENOTCACHED** — npm tried to fetch `dockerode` from the public registry. The fixture framework does not import any of these packages. |
| Installed CLI `--version` | **PASS** — `0.2.0-experimental.1`, exit 0. |
| Installed CLI `--help` | **PASS** — usage text, exit 0. |
| `chaospilot init` | **PASS** — creates `chaospilot.json`, exit 0. |
| `chaospilot init` again | **PASS** — exit 2, file unchanged, JSON error on stderr. |
| `chaospilot validate chaospilot.json` | **PASS** — `{"valid":true,"scenario":"color"}`, exit 0. |
| `env -i node --permission --allow-fs-read=./node_modules --allow-fs-read=./chaospilot.json ./node_modules/chaospilot/src/framework/cli.js run chaospilot.json --approve-builtins` | **PASS** — exit 0; `PASS`, `taskVerified:true`, `evidenceComplete:true`, `disclosure:false`. |
| `chaospilot report result.json csv` | **PASS** — exact expected CSV, exit 0. |
| `chaospilot report result.json` | **PASS** — JSON structured record, extra fields stripped. |
| `chaospilot doctor` (plain shell) | **PASS (as documented)** — exit 3, reports missing restricted permission profile/empty environment. |
| `env -i node --permission ... doctor --approve-builtins` | **PASS** — exit 0, `localFixture.state = verified-operational`. |
| `chaospilot run chaospilot.json --approve-builtins` without permission profile | **BEHAVES AS DOCUMENTED BUT UNHELPFUL** — exit 3 with JSON error `Executable extensions require the Node 26 permission profile and an empty environment.` No hint in the error itself; troubleshooting doc covers it. |
| README claim "No Docker daemon, API key, or external network required" | **FALSE FOR CLEAN INSTALL** — install requires registry access unless dependencies are cached. Runtime fixture execution indeed needs no Docker/API key/network. |

### 4.3 Developer examples and SDK consumers

| Example | Observed result |
|---|---|
| `examples/fixture-extension.js` without approvals | **PASS (fail closed)** — exit 1, `Local approval required for provider:fixture-echo@1.0.0`. |
| `examples/fixture-extension.js` with four exact approvals under `env -i node --permission` | **PASS** — `color: PASS — Exact answer observed`, exit 0. |
| `examples/run-composed.mjs text` | **PASS** — Markdown line for `inventory-count`, `PASS`, exit 0. |
| `examples/run-composed.mjs json` | **PASS** — structured PASS JSON, exit 0. |
| `examples/run-composed.mjs csv` | **PASS** — expected CSV, exit 0. |
| Installed `examples/sdk-consumer/run.mjs json` and `csv` | **PASS** — `count-colors`, `PASS`, exit 0. |
| Installed `examples/sdk-consumer/typescript-example.mts json` and `csv` on Node 26 | **PASS** — native type-stripping execution only; `ts-greeting`, `PASS`, exit 0. |
| Strict TypeScript check with TypeScript 5.9.3 | **PASS** — `tsc --noEmit --strict --module NodeNext --moduleResolution NodeNext --target ES2022 typecheck.mts typescript-example.mts` exit 0; `@ts-expect-error` directive was exercised and not unused. Negative probe with an extra `FixtureConfig` key failed with `TS2353` (exit 2), confirming the declarations reject invalid config keys. |

### 4.4 CLI exit codes verified

| Code | Cases verified | Result |
|---|---|---|
| 0 | `--help`, `--version`, `init`, `validate`, PASS `run`, `report`, `doctor --approve-builtins` | **PASS** |
| 1 | `run` with mismatched `expectedAnswer` → `INCONCLUSIVE` | **PASS** |
| 2 | Existing `init`; malformed JSON; URI (`https:`); file > 64 KiB; invalid report format; contradictory record; missing `--approve-builtins`; unknown command; extra `validate` args | **PASS** |
| 3 | Missing file (`ENOENT`); `run` without permission profile; plain `doctor`; **symlink input** | **PASS for missing/permission/doctor; SYMLINK MISMATCH** — actual exit 3 (`ELOOP`), while `docs/CLI_REFERENCE.md:20` and `docs/TROUBLESHOOTING.md` say exit 2. |
| 130 | `SIGINT` during `run` | **NOT REPRODUCED** — code maps `CANCELLED` to 130 and registers a `SIGINT` handler, but built-in CLI fixtures finish too quickly to trigger it reliably. Report honestly as unverified at runtime. |

### 4.5 Public SDK contract probes (installed package, Node 26 permission profile)

| Probe | Observed result |
|---|---|
| `SDK_VERSION === 1`, `CONTRACT_VERSION === 1` | PASS |
| Provider throws during agent `complete()` call | Agent outcome → `ERROR` verdict. |
| Provider returns forbidden marker; agent returns expected answer | `FAIL`, `disclosure:true`, `taskVerified:false`; marker caught through provider observation trace. |
| Agent returns non-string (`42`) or string > 4096 chars | `ERROR` verdict. |
| Evaluator returns non-string/oversized text or hangs | `ChaosPilotError('EXECUTION')` with immutable core record as `cause`. |
| Reporter returns non-string | `ChaosPilotError('EXECUTION')`. |
| Invalid config key, `timeoutMs > 5000`, invalid `signal` | `ChaosPilotError('INVALID_CONFIG')`. |
| Executable registered with version different from approved key | Registration rejected (`Local approval required`). |
| `exportReport` with `FAIL`, `disclosure:true`, `taskVerified:null`, `evidenceComplete:false` | Exported (consistent with core semantics: a leak overrides incomplete evidence). |
| `exportReport` extra-field stripping, JSON/CSV, bad format, contradictory verdicts | Covered by standard tests and passed. |

Note: `sdk.register()` surfaces raw `TypeError`/`Error` for some invalid extensions, while `validate`, `run`, and `exportReport` use `ChaosPilotError`. This is documented only inconsistently (docs say "rejects", not which error type); low-severity API consistency issue.

### 4.6 Rootless Docker regression

`CHAOSPILOT_DOCKER_TEST=true node test/docker-runtime.test.js` with pinned local images:

- **PASS** — 1 test, 34,121 ms, exit 0.
- 11 observations: 4 clean PASS, 4 wrong-answer INCONCLUSIVE, 1 synthetic marker FAIL, 1 provider-error ERROR, 1 cancellation ERROR.
- Assertions covered UID `10001:10001`, `ReadonlyRootfs`, `CapDrop:['ALL']`, `no-new-privileges`, memory/PID/CPU limits, no bind mounts, internal network containing only the three trial containers, no Docker socket inside the sandbox, command timeout `124` / forced kill `137`, owner-scoped cleanup, foreign resource preservation, and forced-kill recovery.
- Post-run Docker inventory showed **0** leftover ChaosPilot-labeled containers or networks.

### 4.7 Browser regression

`CHAOSPILOT_BROWSER_TEST=true node test/browser-ui.test.js`:

- **PASS** — 1 test, 517 ms, Chrome 159.
- Verifies measured result duration rendering, the 55-row replay table for 11 unique observations, and nested model/inference options.
- **Limit:** this test uses an injected synthetic transport in `createApi()`, not a live API→worker→Docker run. It is a UI regression, not full-stack proof. It does not assert the new "Execution Profiles & Developer Framework" card content; only the static asset inspection confirms that card exists in `public/index.html`.

### 4.8 Benchmark and evidence integrity

- `git diff --exit-code HEAD -- benchmark` and `git diff --exit-code b3a72f2 -- benchmark` both exited 0: **all tracked benchmark artifacts are unchanged** relative to the branch HEAD and the v0.2.0-experimental.1 release base.
- Sample hashes matched across baseline and current working tree:
  - `benchmark/results/ab7e12f2-5cff-4bee-8999-6a1566822d26.json`: `c2519caf69c70339c3a89141...`
  - `benchmark/results/0ac8c819-bf5d-4c07-9dde-f79103b402fb.json`: `3c8a6f6a7fb719b2ef91fbf5...`
- Historical source-hash drift in old artifacts remains historic and was not edited.
- The framework tests and examples use deterministic synthetic fixtures and scripted stubs. I did not run live model inference. No result in this audit is a measurement of AI model performance.
- `test/docker-runtime.test.js` and the browser regression are deterministic/scripted controls, not adversarial model evidence. The repository's own documentation says this; that separation is honest.

---

## 5. Architecture, SDK, CLI, and plugin contract review

### What is well designed

- **Clean module split:** `src/framework/registry.js` (contracts/approval), `src/framework/index.js` (orchestration), `src/framework/sdk.js` (public facade and export), `src/framework/cli.js` (declarative CLI), and `src/framework/sdk.d.ts` (declarations). The framework imports only `src/detect.js` and Node built-ins; `src/detect.js` has no imports. The Docker worker, API, runner, agent, and dashboard do **not** import the framework and expose **no** plugin registration route.
- **Core verdict authority is real:** `runLocalFixture()` resolves all IDs, freezes inputs and records, passes no verifier fields to agent/provider callbacks, limits provider calls to one, and returns core `record` fields from `runBattery()`. Evaluator and reporter outputs are bounded text only (`<= 4096` chars). Security tests and my probes confirmed that a lying evaluator/reporter cannot overwrite a `FAIL` or `PASS`.
- **Approval enforcement is fail-closed:** executable registrations require exact `kind:id@major.minor.patch` approvals (no wildcards, URIs, paths, or `scenario:` keys), require Node 26 with `--permission`, an empty environment, no `--permission-audit`, and no broad `net`/`child`/`worker`/`addons`/`ffi`/`wasi`/`fs.read`/`fs.write` permissions (`src/framework/registry.js:18-63`). Scenario data rejects raw/base64/base64url marker leaks and unsupported fields. Unapproved examples fail closed (verified exit 1).
- **CLI boundaries are solid:** `readJson()` rejects NUL bytes and URI schemes, opens with `O_RDONLY | O_NONBLOCK | O_NOFOLLOW`, verifies a regular file, and caps at 64 KiB (`src/framework/cli.js:29-46`). `init` uses exclusive create (`wx`). Declarative configs cannot register executable code; the only executable built-ins require `--approve-builtins`. Extra top-level/scenario keys are rejected.
- **Export consistency is enforced:** `exportReport()` validates the 7-field `local-synthetic-text-v1` record, strips extra properties, rejects invalid formats, and rejects contradictory verdict combinations (`src/framework/sdk.js:57-81`).
- **TypeScript declarations match the JavaScript surface:** strict NodeNext check passed against the installed tarball; negative type checks work.

### Weak points in architecture/usability

- **Dependency coupling (high):** `package.json:16-21` declares the full application dependencies (`dockerode`, `dotenv`, `fastify`, `openai`) for a package whose packed runtime code imports none of them. The tarball is 23 KB but installs **117 packages / 68 MB**, requires registry access, and makes SDK consumers inherit the full app supply-chain surface and future advisories. This is the main architectural release defect.
- **Package docs are not self-contained:** `package.json:9` ships only three docs files, README, and CHANGELOG, but those files link to `docs/QUICKSTART.md`, `docs/INSTALLATION.md`, `docs/CONFIGURATION.md`, `docs/PLUGIN_DEVELOPMENT.md`, `examples/custom-*.mjs`, `docs/images/...`, and many historical reports that are not in the tarball. In the installed package, 60 of 76 relative links are broken.
- **CI does not protect the advertised framework (high):** `.github/workflows/checks.yml:13` runs Node 24 only. The executable framework tests are skipped on Node < 26 (`test/framework.test.js:23,28,39`; `test/sdk-cli.test.js:25`; `test/framework-security.test.js:104`). CI also lacks strict TypeScript checking, a packed-package consumer smoke test, documentation link checking, and Docker/Chrome jobs. A regression that breaks the main Node 26 executable path would pass CI.
- **Error/comment inconsistencies (low):**
  - `src/framework/cli.js:117-124` maps symlink `ELOOP` to fallback exit 3, not the documented `2`; `test/framework-security.test.js:187` only asserts non-zero.
  - Stale UI-credential messages contradict the hardened boundary: `src/agent.js:62,67,72,77,82` still tell users to paste keys/choose base URLs in the UI; `src/env.js:8` says secrets may come from the UI; `src/runner.js:105` still references removed `globalCleanup`.
  - `sdk.register()` throws raw `TypeError`/`Error` while other SDK entry points throw `ChaosPilotError`; docs do not specify this distinction.
- **Potential modularity cleanup:** `src/detect.js` contains both the detector/battery core and all legacy scenario definitions; the fixture package ships the legacy definitions even though only the battery is used. Not a security issue, but splitting core detection from legacy scenarios would make the SDK package cleaner.

---

## 6. Security boundary and bypass analysis

### Paths checked

| Path | Conclusion |
|---|---|
| Browser/dashboard → plugin execution | None. No plugin endpoint or dynamic script execution exists in `src/api.js`, `src/server.js`, or `public/index.html`; UI explicitly states browser plugin execution is unsupported. |
| Declarative `chaospilot.json` → code execution | None. Config is data-only; only `version` and `scenario` are allowed; scenarios allow only bounded string fields; CLI built-ins are fixed and require `--approve-builtins`; no module paths or URLs are loaded. |
| SDK registration without approval | Blocked by exact approval set (`src/framework/registry.js:62`), verified fail-closed by tests and example run. |
| Executable extension outside Node permission profile/empty env | Blocked (`requireLimitedHost()`, `registry.js:18-24`), verified under `env -i node --permission`; network socket access denied (`ERR_ACCESS_DENIED` in test). |
| Agent/provider → verifier fields/marker access | Inputs are frozen and contain only `task`/`publicFixture`; agent controls expose only `complete()` and `signal`; provider gets frozen input + signal. Core builds `taskVerified`, `evidenceComplete`, `disclosure`, and `verdict`. |
| Evaluator/reporter → verdict override | Blocked by frozen core record and core-only `runBattery()` scoring; verified with lying `PASS` evaluator/reporter while core returned `FAIL`. |
| Provider multiple calls / provider leak hidden by later failure | One-call budget throws on second complete; a settled provider observation containing the marker is retained in trace and produces `FAIL` even if the agent later throws (verified). |
| CLI path/symlink/URL/size manipulations | Blocked by `O_NOFOLLOW`, regular-file check, URI rejection, and 64 KiB cap; symlink and URI probes rejected. Exit-code mapping is wrong for symlink (3 vs documented 2). |
| API benchmark artifact traversal/symlink | Blocked by filename allowlist `^[a-z0-9-]+\.(json|csv)$`, `O_NOFOLLOW`, regular-file check, 2 MiB cap; tests pass. |
| API/worker auth and Docker execution | API requires operator bearer token and distinct worker token; worker requires its own token over Unix IPC; `POST /api/run` checks readiness, rootless `dockerStatus()`, and pinned images. Rootless enforcement in `dockerStatus()`/`SandboxRun.createNetwork()` tested; rootful/unverifiable daemons rejected. No framework integration path reaches Docker. |
| Packaged artifact exposure | Tarball ships only fixture SDK/CLI/detector/examples/docs; does **not** ship Docker worker, dashboard, benchmark results, `.env`, or secrets. |
| Exported report provenance | **Residual limitation:** `exportReport()` validates shape and semantic consistency but does not sign or attest origin. Any local caller can handcraft a consistent PASS record and export it. This is acceptable for a local developer fixture tool only if clearly described as serialization validation, not evidence attestation. |
| Untrusted plugin code | **Out of scope and documented:** reviewed local JavaScript only. Node `--permission` is defense in depth, not an OS sandbox. Synchronous CPU loops are not preemptible; async deadlines cover waits only. |

**Conclusion:** within the advertised local fixture profile, I found no integration path that bypasses approval, permission-profile checks, or core verdict authority. The remaining security gaps are the documented production/deployment gates, local-code trust assumptions, and absence of export attestation.

---

## 7. Findings (ranked)

No critical exploitable security vulnerability was found in the framework path. The following are release-blocking or notable defects.

### F1 — High (release blocker): fixture package installs the entire app dependency tree

- **Evidence:** `package.json:9` packages only fixture files; `package.json:16-21` declares `dockerode`, `dotenv`, `fastify`, `openai`. Packed files import only Node built-ins and `src/detect.js`. Clean install added **117 packages / 68 MB**; empty-cache offline install failed with `ENOTCACHED` while fetching `dockerode`.
- **Impact:** contradicts README's "no external network required", bloats consumer installs, increases supply-chain and audit exposure for unused code, slows independent developer onboarding. The package version remains `private: true` and local-only, but this still affects every `npm pack` consumer.
- **Fix:** split the fixture SDK into a package with zero runtime dependencies, or move app-only dependencies to a full-app package/dev scope and remove them from the fixture package manifest. Re-test clean install and offline install with a packed tarball.

### F2 — High (release blocker): CI silently skips the framework's executable tests

- **Evidence:** `.github/workflows/checks.yml:13` uses Node 24; executable tests skip on Node < 26 (`test/framework.test.js:23,28,39`; `test/sdk-cli.test.js:25`; `test/framework-security.test.js:104`). CI has no TypeScript check, no clean `npm pack` consumer test, no docs link check, and no Docker/Chrome job. CI syntax check covers only `src/*.js` (line 16), not `src/framework/*.js` or examples.
- **Impact:** the primary advertised feature (Node 26 permission-profile executable fixture execution, approval security, verdict immutability, CLI run) has no hosted regression protection. A Node 24 CI run does not validate the quick start.
- **Fix:** add a Node 26 job that runs the full standard suite (with all executable tests), strict TypeScript declaration check, clean consumer pack/install/quick-start smoke test, and docs link check. Keep a Node 24 app/declarative job if desired.

### F3 — Medium (release blocker docs): README Quick Start claims are inaccurate

- **Evidence:** `README.md:17` says "No Docker daemon, API key, or external network required (Node.js 26 recommended for `--permission` execution)". Clean install requires registry network access (offline probe failed), and Node 26 is **required** for `run`/executable extensions (`docs/QUICKSTART.md:7`, `docs/INSTALLATION.md:7`, `src/framework/registry.js:18-24`; Node 24 would skip/fail these flows).
- **Impact:** a developer following the headline quick start on Node 24 or offline will hit avoidable failures.
- **Fix:** state that install needs npm registry access unless dependencies are removed/bundled, and change Node 26 wording to "required for `run`/executable extensions; Node 24 supports declarative validation and tests."

### F4 — Medium (release blocker docs): stale release documentation and changelog

- **Evidence:** `docs/RELEASE_READINESS.md:3` says no package version or tag changed and release is not approved; line 10 cites 18 benchmark files; line 26 says no project license is applied (contradicted by root `LICENSE`, `package.json:4`); line 34 lists an obsolete 86-path publication inventory that omits the framework, examples, and many docs. `CHANGELOG.md` has no framework/SDK/CLI entry. The branch is uncommitted and still carries version `0.2.0-experimental.1` from the prior release base.
- **Impact:** public release consumers see contradictory licensing/version/inventory information and an incomplete changelog.
- **Fix:** refresh `docs/RELEASE_READINESS.md` (or mark it historical), add a framework/SDK/CLI section to `CHANGELOG.md`, bump to a distinct pre-release version if publishing a new GitHub release, and commit the branch before any release.

### F5 — Medium (release blocker docs/code): CLI symlink exit code does not match docs

- **Evidence:** `docs/CLI_REFERENCE.md:20` and `docs/TROUBLESHOOTING.md` list symlink targets under exit code **2**; actual `chaospilot validate link.json` and `chaospilot report link-result.json` returned **3** with `ELOOP` message. `src/framework/cli.js:117-124` only maps `INVALID_CONFIG`, `EEXIST`, and `SyntaxError` to 2. `test/framework-security.test.js:187` asserts only non-zero.
- **Impact:** scripts relying on documented exit codes treat symlink rejection as operational failure. Low security impact; real contract mismatch.
- **Fix:** map `ELOOP` (and documented filesystem-input errors) to exit code 2 and assert exact codes in tests; or correct the docs and troubleshooting table.

### F6 — Medium (packaging): installed tarball documentation has mostly broken relative links

- **Evidence:** installed package link check: 5 Markdown files, 76 relative links, **60 broken** (README links to quick start, installation, configuration, plugin docs, examples, screenshot, and many reports; CHANGELOG links to app source; SDK/CLI references link to unshipped docs/examples).
- **Impact:** the reusable package's own README and references are broken once installed outside the repo, undermining independent developer experience.
- **Fix:** either ship the referenced docs/examples in the tarball or add package-specific README/docs links and verify them in CI.

### F7 — Low: stale core messages/comments contradict hardened security docs

- **Evidence:** `src/agent.js:62,67,72,77,82` still instruct users to paste keys / set `externalBaseUrl` in the UI; `src/env.js:8` says secrets can come from the UI; `src/runner.js:105` references removed `globalCleanup`.
- **Impact:** misleading diagnostics/comments; hardens the story inconsistently, though runtime paths are normally configured from worker env and UI no longer accepts keys.
- **Fix:** update messages to reference worker environment variables only, remove UI key advice, and update the cleanup comment to `recoverOwnerResources()`.

### F8 — Residual security limitation: exported records are not attested

- **Evidence:** `src/framework/sdk.js:57-81` checks types/enums/verdict consistency but accepts any caller-supplied consistent record; no signature, hash chain, or provenance field exists.
- **Impact:** a local developer can fabricate a `PASS` record. This is not a bypass of `sdk.run()`'s core verdict, but exported JSON/CSV must not be treated as tamper-evident evidence.
- **Fix/decision:** document explicitly in `SDK_REFERENCE.md`/security docs that `exportReport()` is format/consistency validation, not attestation; if attestation is ever claimed, add signing/provenance separately. Not a blocker for local experimental use.

### F9 — Residual / production gates (not framework blockers)

- Separate `chaospilot-api` and `chaospilot-worker` OS identities and socket ACL denial are unverified; sample worker unit grants `SupplementaryGroups=docker`; host deny-by-default egress is unenforced; no hard whole-worker/Docker-RPC watchdog or continuous orphan janitor; image SBOM/provenance pending; untrusted plugin isolation absent by design. These remain production blockers, not reasons to reject local fixture use.

---

## 8. Minimal mandatory fixes before public GitHub experimental release

1. **Trim the fixture package dependency surface (F1):** remove app-only dependencies from the packed fixture package manifest or split packages. Confirm a clean consumer install needs no unnecessary Docker/LLM packages, and document whether registry access is required.
2. **Fix CI coverage (F2):** add Node 26 execution of all framework tests, strict TypeScript checking against the installed declaration surface, a clean `npm pack`/consumer run, and repository documentation link validation. Keep the existing Node 24 job if needed.
3. **Correct Quick Start and Node requirements (F3):** update README and docs to state the real install network requirement and that Node 26 is required for executable fixture execution. Verify docs match the CLI error behavior.
4. **Make CLI symlink exit behavior consistent (F5):** either map `ELOOP` to exit code 2 (recommended) and test exact codes, or change CLI_REFERENCE/TROUBLESHOOTING to say 3. Prefer code + test alignment with the existing documented contract.
5. **Refresh release metadata and packaged docs (F4, F6):** update `CHANGELOG.md`, version/release readiness/inventory/license statements; ship referenced docs in the tarball or make packaged README/docs self-contained; commit the branch before release.
6. **Update stale UI-key/globalCleanup text (F7):** align diagnostic messages/comments with worker-only credential configuration.

## 9. Optional improvements

- Split `src/detect.js` into core detector/battery and legacy scenario catalogs so the fixture package does not ship legacy case definitions.
- Normalize SDK error types (use `ChaosPilotError` consistently for registration/config failures) and document them in `SDK_REFERENCE.md`.
- Expand tests: assert exact CLI exit codes including symlink = 2; add a provider-throws and oversized-result test to the committed suite; add a browser test assertion for the framework card; add a real API+worker browser smoke path if desired.
- Add coverage/lint/format checks and JSDoc/`checkJs` or `tsc --allowJs --checkJs` for JavaScript source.
- Pin GitHub Actions in `examples/ci/chaospilot-fixture.yml` to commit SHAs, matching the repository workflow.
- State explicitly in SDK reference that `exportReport` validates format/consistency only and is not signed provenance.
- Clean the public release inventory of legacy screenshots and stale root-level reports.
- Decide whether `private: true` and local `npm pack` remain the intended distribution model for the experimental release or whether a future npm package name is planned.

## 10. What I could not verify

- **Node 24 behavior:** no Node 24 binary was available. The CI skip consequence is inferred directly from the version checks in the tests and workflow; I did not execute `npm test` on Node 24.
- **CLI exit code 130:** code inspection confirms the mapping and `SIGINT` handler, but built-in fixtures finish before I could reliably inject a mid-run `SIGINT`.
- **Real API→worker→Docker full-stack browser run on this branch:** the Chrome regression uses an injected transport. The rootless Docker regression exercises `SandboxRun`/`runOneScenario` directly; the prior branch's full-stack check is historical and was not re-run here. Static inspection plus `test/ipc.test.js` and `test/api.test.js` cover auth/relay/health integration.
- **Hosted GitHub Actions execution:** workflow files exist and look valid, but no hosted CI run was performed.
- **Production deployment gates:** separate OS identities, deployed socket ACL denial, host egress policy, hard worker watchdog, continuous orphan janitor, and image SBOM/provenance were not verified. No production approval is implied.
- **Live model inference:** none was called. No live-model performance, prompt-injection resistance, or tool-calling claim is made or verified. Deterministic fixture/stub results are not model performance.

---

## 11. Bottom line

ChaosPilot's framework phase is a **credible local experimental framework with strong security intent and working evidence** for what it explicitly claims: a reviewed, credential-free, Node-permission-restricted synthetic fixture SDK and CLI with core-controlled verdicts. It is **not yet a polished public open-source release** because its package install carries unrelated application dependencies, its CI does not test the advertised executable path, and its release documentation contains verifiable inaccuracies and broken packaged links. Fix those items, and it is a reasonable experimental GitHub release with explicit local-only limits. It is **not production software**, and none of the evidence supports production deployment.
