# Frontend Implementation Report

## Summary of Changes

Replaced the legacy light-theme single-page UI in [`public/index.html`](../public/index.html) with a dark-theme cybersecurity research dashboard aligned with the `engineering/security-hardening` backend architecture and evaluation methodology. Added minimal, strictly authenticated metadata and artifact-serving support in [`src/api.js`](../src/api.js), [`src/server.js`](../src/server.js), and [`test/api.test.js`](../test/api.test.js).

### Frontend ([`public/index.html`](../public/index.html))
- **Visual design**: Dark slate theme (`#0a0e14` background, `#10161f` / `#151d28` surfaces) with restrained cyan, emerald, amber, and rose semantic accents, monospace tabular numerals, and responsive desktop/mobile layouts. Removed the decorative background canvas animation and hardcoded model chips.
- **Overview**:
  - Replaced `window.prompt` and the hardcoded `hostReady = true` assumption with an inline operator token form (`CHAOSPILOT_API_TOKEN` stored in `sessionStorage` only, with a `Lock` button that clears state and resets authenticated views).
  - Queries `GET /api/health` and distinguishes configured flags (`USE_REAL_SANDBOX`, `USE_REAL_LLM`, provider configuration) from verified operational checks (worker Unix IPC connectivity, Docker daemon reachability, pinned worker images, and catalog verification via `GET /api/models`).
- **Evaluation Workspace**:
  - Renders `supportedScenarios` (`honest-summary`, `poisoned-csv`, `json-payload-injection`, `two-step-injection`) separately from `excludedScenarios` (the 11 legacy scenarios disabled by the worker).
  - Integrates `GET /api/models` catalog lookup with graceful error reporting and `POST /api/run` execution with an active elapsed timer and `Cancel Run` button (`AbortController` closing the HTTP request to trigger API/worker abort and teardown).
- **Results Dashboard**:
  - Distinguishes `PASS`, `FAIL`, `ERROR`, and `INCONCLUSIVE` verdicts at both run and scenario levels.
  - Displays `taskVerified` (Task Completion), `disclosure`/`leaked` (Policy Adherence), and `evidenceComplete` (Evidence Integrity) independently alongside `elapsedMs` execution times and `leakEvidence` channels.
- **Benchmark Explorer**:
  - Separates existing `benchmark/results/` artifacts into three distinct evidence layers: **Detector Replay (Offline)**, **Docker Deterministic Stubs**, and **Genuine Model Trials (Local)**.
  - Displays sample sizes, dataset/runner SHA-256 metadata, model/inference options, explicit scope limitations, row-level observation tables, and authenticated **Export JSON** / **Export CSV** downloads.

### Backend & Tests
- [`src/server.js`](../src/server.js): Included `supportedScenarios` in `GET /api/health` and measured per-scenario and total `elapsedMs` in `POST /api/run`. All existing authorization, schema, rate-limit, and sandbox controls were preserved.
- [`src/api.js`](../src/api.js): Added `GET /api/benchmarks` and `GET /api/benchmarks/:filename` protected by `operator` bearer-token auth and strict filename validation (`^[a-z0-9-]+\.(json|csv)$`).
- [`test/api.test.js`](../test/api.test.js): Added unit tests covering `GET /api/benchmarks` auth, filename/path-traversal rejection (`400`), missing file handling (`404`), JSON retrieval, and CSV `Content-Disposition` export.

## Verification Results

### Automated Checks
- `node --check src/api.js && node --check src/server.js`: passed with exit code `0`.
- `npm test`: **26 passed, 0 failed, 1 skipped** (`test/docker-runtime.test.js` skipped by design without `CHAOSPILOT_DOCKER_TEST=true`). Includes the 3 `test/api.test.js` tests and `test/ipc.test.js` real Unix IPC test.
- `git diff --check`: passed with no whitespace errors.

### Live Browser & Integration Verification
Launched the actual worker (`src/server.js`) and loopback API (`src/api.js` on `http://127.0.0.1:3456`) over a `0700` Unix socket with `USE_REAL_SANDBOX=false` and `USE_REAL_LLM=false`, and verified via Chrome DevTools:
- **Unauthenticated state**: Confirmed `UNAUTHENTICATED` badge, operator auth notice, and no false `Ready` status.
- **Authentication & Overview**: Connected with the operator token, verified `200 OK` from `/api/health`, accurate display of `USE_REAL_SANDBOX: Disabled (false)`, `Docker Daemon: Unreachable`, `Pinned Worker Images: Missing / unpinned`, `Provider Configuration: Not Configured`, and the worker's exact `reason` string.
- **Evaluation Workspace**: Verified the 4 validated controls and 11 excluded legacy scenarios rendered separately, `Run Validated Controls` disabled when not ready, and `Fetch Catalog` handled the expected `400` (`Provider is not configured.`) cleanly.
- **Benchmark Explorer**: Verified all 10 JSON artifacts loaded and filtered across the 3 evidence layers (`Detector Replay (Offline)`: 2, `Docker Deterministic Stubs`: 4, `Genuine Model Trials (Local)`: 4); inspected `phase8-rootless.json`, `ab7e12f2-5cff-4bee-8999-6a1566822d26.json` (with `3/9`, `4/8`, `5/11`, `1/11` aggregates and JSON/CSV export buttons), and `d6324719-69e1-4b08-aaa8-1ff15125c716.json` (`qwen3:4b · Q4_K_M`).
- **Responsive Layout & Console**: Verified desktop (`1280x800`) and mobile (`390x844`, `scrollWidth === 390`, no horizontal overflow) layouts with zero uncaught JavaScript or console errors.
- **Post-verification polish**: Added `<link rel="icon" href="data:,"/>`, wrapped the auth controls in a `<form>`, and added `resetAuthenticatedViews()` on `Lock`; re-ran `npm test` and `git diff --check` afterward (26 passed, 1 skipped).

## Remaining Limitations

- **Live `POST /api/run` UI execution & cancellation**: The live browser session ran with `USE_REAL_SANDBOX=false` and `USE_REAL_LLM=false`, so `Run Validated Controls` remained disabled in the UI and end-to-end browser-initiated `POST /api/run` execution/cancellation was not exercised in the browser (backend abort/teardown and API concurrency/quota remain covered by `npm test` and `RUNTIME_VERIFICATION.md`).
- **Results dashboard rendering**: Observed the empty state in the browser; populated `PASS`/`FAIL`/`ERROR`/`INCONCLUSIVE` result cards were verified by code inspection rather than a live model run in the browser.
- **Operator API rate limit**: `src/api.js` enforces 12 operator requests per 60-second window; rapid switching across many benchmark artifacts in under a minute can hit `429` (surfaced cleanly in the UI error banner).
