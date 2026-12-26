# Phase 4 Developer Experience Report

Branch: `engineering/framework-phase-1` (no commit, push, package publication, external inference, or unnecessary dependencies added).

## Deliverables

### 1. Runnable Developer Examples (`examples/`)
Every example uses actual public framework APIs (`chaospilot` / `src/framework/sdk.js`, `src/framework/index.js`, and `src/framework/cli.js`):

- [`examples/custom-scenario.mjs`](examples/custom-scenario.mjs) — declarative benign scenario (`inventory-count`).
- [`examples/deterministic-provider.mjs`](examples/deterministic-provider.mjs) — credential-free deterministic provider honoring `AbortSignal` and single-call budget.
- [`examples/custom-agent.mjs`](examples/custom-agent.mjs) — basic custom agent calling `controls.complete()`.
- [`examples/custom-evaluator.mjs`](examples/custom-evaluator.mjs) — advisory evaluator reading frozen `FixtureRecord`.
- [`examples/custom-reporter.mjs`](examples/custom-reporter.mjs) — custom Markdown summary reporter.
- [`examples/run-composed.mjs`](examples/run-composed.mjs) — composes all five extensions and outputs `text`, `json`, or `csv`.
- [`examples/sdk-consumer/typescript-example.mts`](examples/sdk-consumer/typescript-example.mts) — standalone TypeScript SDK integration using Node 26 native `.mts` execution.
- [`examples/ci/chaospilot-fixture.yml`](examples/ci/chaospilot-fixture.yml) — CI/CD GitHub Actions workflow using the declarative CLI.
- Existing examples retained and verified: [`examples/fixture-extension.js`](examples/fixture-extension.js), [`examples/sdk-consumer/run.mjs`](examples/sdk-consumer/run.mjs), [`examples/sdk-consumer/typecheck.mts`](examples/sdk-consumer/typecheck.mts).

### 2. Developer Documentation & GitHub Readiness
- Created [`docs/QUICKSTART.md`](docs/QUICKSTART.md) — 5-minute clean-consumer guide (CLI, JS SDK, TS `.mts` SDK).
- Created [`docs/INSTALLATION.md`](docs/INSTALLATION.md) — local tarball consumer install vs. full checkout with rootless Docker.
- Created [`docs/PLUGIN_DEVELOPMENT.md`](docs/PLUGIN_DEVELOPMENT.md) — extension lifecycle, approvals, Node 26 `--permission`, and anti-patterns.
- Created [`docs/CONFIGURATION.md`](docs/CONFIGURATION.md) — `chaospilot.json`, `FixtureConfig`, API/worker env vars, and `POST /api/run` schema.
- Created [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md) — common framework, CLI, Docker worker, and dashboard diagnostics.
- Created [`CONTRIBUTING.md`](CONTRIBUTING.md) — setup, required checks, security boundaries, and doc layout.
- Updated [`docs/SDK_REFERENCE.md`](docs/SDK_REFERENCE.md), [`docs/CLI_REFERENCE.md`](docs/CLI_REFERENCE.md), and [`docs/FRAMEWORK_ARCHITECTURE.md`](docs/FRAMEWORK_ARCHITECTURE.md) with exact hardened signatures, error codes, exit codes (`0`, `1`, `2`, `3`, `130`), `O_NOFOLLOW`/URI boundaries, and `exportReport()` consistency checks.
- Rewrote [`README.md`](README.md) with a developer-first identity, architecture diagram, runnable examples table, separated benchmark evidence, honest limitations, documentation index, and live screenshot.

### 3. Dashboard Integration & Live Screenshot
- Updated [`public/index.html`](public/index.html) (preserving the existing dark slate theme, palette, and dynamic CSP script hash):
  - Added an **Execution Profiles & Developer Framework** card in Overview clearly distinguishing **Docker-Backed Profile** from **Local Fixture Framework (SDK / CLI)**, listing supported extension kinds, explicit approval requirements, immutable core verdicts, CLI/SDK quick-start commands, and explicitly noting that browser-based plugin execution is not supported.
  - Updated `Docker Daemon` status display to show `Operational (rootless)` when `/api/health` reports `dockerRootless: true`.
- Captured [`docs/images/dashboard-overview.png`](docs/images/dashboard-overview.png) (`1400x1080`, 2x DPR, 488,781 bytes) directly from the live loopback API (`src/api.js`) + worker (`src/server.js`) over Unix IPC using headless Chrome.

## Actual Verification Results

| Check | Observed Result |
|---|---|
| Repo examples under `env -i node --permission` | **PASS** — `fixture-extension.js` (`color: PASS — Exact answer observed`), `run-composed.mjs` (`text`, `json`, `csv` all `PASS` for `inventory-count`). |
| Clean consumer Quick Start (`npm pack` -> `/tmp/cp-quickstart-*` -> `npm install --ignore-scripts`) | **PASS** — Installed CLI `init`, `validate`, `run --approve-builtins`, `report result.json csv` (`PASS`); JS consumer `run.mjs json` (`count-colors`, `PASS`); TS consumer `typescript-example.mts` (`json` and `csv`, `ts-greeting`, `PASS`). |
| Documentation link audit (35 Markdown files) | **PASS** — `322` relative links checked, `0` broken. |
| `node --check` (src, framework, test, benchmark, image, examples `.mjs`) | **PASS** (exit 0). |
| `npm audit --omit=dev` | **PASS** — `found 0 vulnerabilities`. |
| `npm test` | **PASS** — **40 tests: 38 pass, 0 fail, 2 skipped** (opt-in Docker & Chrome skipped by default). |
| `CHAOSPILOT_BROWSER_TEST=true node test/browser-ui.test.js` | **PASS** — 1 test in **556 ms** (dashboard duration, 55-row replay table, nested inference options). |
| `git diff --check` | **PASS** (no whitespace issues). |

## Notes & Remaining Limitations
- **`tsc --noEmit` not re-run in Phase 4:** `tsc` is not installed on this host, so TypeScript SDK integration was verified via Node 26 native type-stripping execution of [`examples/sdk-consumer/typescript-example.mts`](examples/sdk-consumer/typescript-example.mts). Earlier Phase 2 declaration checking with TypeScript 5.9.3 is recorded in [`SDK_IMPLEMENTATION_REPORT.md`](SDK_IMPLEMENTATION_REPORT.md).
- **Docker regression not re-run in Phase 4:** No Docker/sandbox/worker runtime files were modified during Phase 4; the latest rootless Docker verification (`33.1 s`, `PASS`) is recorded in [`FRAMEWORK_SECURITY_REPORT.md`](FRAMEWORK_SECURITY_REPORT.md).
- **Private local package:** `chaospilot` remains `"private": true` and is consumed locally via `npm pack`; no public registry publication occurred.
- **Security & evaluation limits unchanged:** Untrusted plugins, remote plugin loading, external targets, live-model robustness, and production host isolation gates remain out of scope / unverified as documented in [`SECURITY.md`](SECURITY.md) and [`FRAMEWORK_SECURITY_REPORT.md`](FRAMEWORK_SECURITY_REPORT.md).
