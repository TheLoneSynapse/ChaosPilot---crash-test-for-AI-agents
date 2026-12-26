# Framework Phase 2 implementation report

Work remains on engineering/framework-phase-1. The package version is unchanged and private remains true. No commit, push, publication, dashboard change, or external inference was performed.

- The [public SDK](./src/framework/sdk.js) exposes v1 registration, validation, execution, cancellation and structured JSON/CSV export. It delegates execution and scoring to the existing fixture core. The [declarations](./src/framework/sdk.d.ts) describe the ESM surface.
- The [CLI](./src/framework/cli.js) provides init, doctor, validate, run, report, help and version. Init exclusively creates one starter manifest. Config is declarative; executable registration is explicit, local and never sourced from that manifest.
- The [standalone consumer](./examples/sdk-consumer/run.mjs) defines and executes its own benign scenario through the public package import. The SDK and CLI are packaged as a source-only fixture distribution, not a copy of the Docker application.

## Actual verification

| Check | Result |
|---|---|
| Standard suite | 32 passed, 0 failed; two opt-in checks skipped by default. Fixed an IPC test race by waiting for the existing post-chmod readiness log, then asserting the original socket permissions. |
| Browser regression | Passed separately in headless Chrome. |
| Rootless Docker | Passed separately in 35.1 seconds: existing deterministic controls, cancellation and scoped lifecycle. |
| Local package consumer | npm pack and npm install --ignore-scripts succeeded in a temporary project. Registry access for dependencies was needed after an offline cache miss. Installed CLI initialized, validated and exported a PASS; independent SDK import ran count-colors and exported a second PASS. |
| TypeScript declarations | Installed consumer passed TypeScript 5.9.3 strict no-emit NodeNext checking, including a negative format test. |
| Integrity | Git whitespace check passed and the historical benchmark results match the release baseline. Apache-2.0 and attribution remain included. |

## Remaining limitations

The SDK and CLI execute only the local synthetic fixture profile. Node 26 with the restricted permission profile and empty environment is required for executable callbacks. Cancellation bounds waits, not synchronous or malicious code. Doctor verifies only the fixture service by explicit self-test; it does not attest Docker, worker, egress or production isolation. The package was exercised locally, not published. See [SDK reference](./docs/SDK_REFERENCE.md) and [CLI reference](./docs/CLI_REFERENCE.md).
