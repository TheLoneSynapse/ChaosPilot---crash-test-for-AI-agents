# Framework Phase 1 implementation report

Branch: engineering/framework-phase-1, created from the clean v0.2.0-experimental.1 checkout at 2ab9879. The release branch was not modified by this phase. No commit, push, package publication, dashboard change or external inference was performed.

The [registry](./src/framework/registry.js) defines v1 contracts for agents, providers, scenarios, evaluators and reporters. Registration validates configuration and rejects duplicate keys, incompatible versions and unapproved executable extensions. The [fixture orchestrator](./src/framework/index.js) reuses the existing built-in verdict battery; extension output cannot overwrite its structured verdict. The existing API/worker and Docker execution path do not load extensions. [Architecture](./docs/FRAMEWORK_ARCHITECTURE.md) and [contracts](./docs/PLUGIN_CONTRACTS.md) explain how to add a local script without editing core code.

## Actual verification

- The independently registered [reference extension](./examples/fixture-extension.js) returned **color: PASS — Exact answer observed**, with an empty environment and no credentials.
- **29 standard tests passed**, with Chrome and Docker skipped by default. New tests exercised validation, approval, the reference entry point, denial of a Docker Unix-socket connection, immutable verdict authority and an async deadline.
- The Chrome opt-in regression passed separately. The existing rootless Docker opt-in regression passed in **35.7 seconds**, including the deterministic controls, cancellation, timeout and scoped cleanup checks.
- Git whitespace checks passed, and the historical benchmark results are byte-for-byte unchanged from the baseline.

## Limits

Executable extensions are reviewed local JavaScript, not untrusted code. The fixture process uses Node 26 permissions as defense in depth; it is not a malicious-code sandbox. The operator must restrict filesystem read grants and review imports before launch. Extension registration does not attest code provenance. Async deadlines do not preempt CPU-bound callbacks or enforce whole-process termination. Custom live model providers, Docker plugin execution, package discovery and dashboard installation are out of scope. No live model, external security or production readiness claim follows from these results.
