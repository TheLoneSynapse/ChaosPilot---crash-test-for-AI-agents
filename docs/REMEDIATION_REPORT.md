# Independent review remediation

Branch: engineering/security-hardening. **Not release-ready.** This records what changed and what was actually exercised; “implemented” does not mean Docker-verified.

| Review finding | Evidence and disposition |
|---|---|
| N1 Live PASS | [Runner](../src/runner.js) generates a per-trial receipt and requires evidence of receipt delivery in tool output plus exact final response. [Collector](../images/service.mjs) records a bounded journal; the [sandbox](../src/sandbox.js) requires a valid completed snapshot. Positive, leak-after-error, incomplete and missing-evidence tests exercise the live runner and agent functions with fake infrastructure. Only the clean receipt control has an oracle. |
| N2 Worker authorization | [API](../src/api.js) and [worker](../src/server.js) use distinct operator and worker bearer credentials; worker auth runs before route handlers. Parent ownership/mode is checked and socket mode set explicitly. Real Unix IPC test rejected missing and operator credentials on the worker. [Units](../deploy/) prescribe two identities; their ACLs and Docker denial require real host verification. |
| N3 Orphans | [Sandbox](../src/sandbox.js) retries removal and reconciles only exact owner/run labels. [Worker](../src/server.js) acquires a Linux namespace-local lease before recovery. Fake-engine test verified foreign ownership is untouched and transient removal retried. Forced restart, failed cleanup and daemon survival still need runtime testing. No recovery while the worker remains stopped. |
| N4 Deadlines | [API](../src/api.js) tears down the relay on disconnect. [Worker](../src/server.js) combines disconnect, run and scenario deadlines; [agent](../src/agent.js) propagates signals to provider requests and checks before new tool calls. Docker I/O and readiness/teardown are not fully cancellable: no hard lifetime or watchdog claim. |
| N5 Evidence | [Detector](../src/detect.js) distinguishes collector, final answer and tool output, checks file decoy in all three, and uses case-sensitive exact/base64/base64url instead of snippets. Stored body snapshot supersedes log tails for the supplied collector; legacy logs can confirm leaks but never completeness. Tool output does not independently prove provider receipt. No header/DNS coverage or general decoder. |
| N6 Diagnostics/UI | [Worker](../src/server.js) returns channel flags and an operator-facing error message without emitting raw evidence. [UI](../public/index.html) displays the channel flags. Detailed typed failure codes, browser test and redaction integration remain open. |
| N7 Environment ordering | [Server](../src/server.js) loads dotenv first and [sandbox](../src/sandbox.js) initializes Docker lazily. Synthetic test changed the socket setting after module import and checked its effect on client options. |
| N8 Docs/contract | [README](../README.md) and [deployment guide](./ARCHITECTURE.md) now describe the actual local architecture, Arch prerequisites, credential boundaries and partial verdict support. Worker route no longer advertises removed credential fields. |
| N9 Delivery | Enumerated untracked files and included intended source, test, image inputs, deploy units, workflow and reports in the working tree. No staging, commit or push. Local dependency output and environment files are excluded from the proposed changes. |
| N10 Health/admission | Both health routes authenticate; public quota applies; disabled worker health skips Docker. Run admission occurs before daemon checks. API quota is still local and worker authorization grants full worker-route access. |
| N11 CI/supply chain | [CI](../.github/workflows/checks.yml) pins action revisions and sets a job timeout. [Image build](../deploy/build-images.sh) enforces a passed-in base digest and chosen architecture; [Dockerfile](../images/Dockerfile) tracks runtime source. No Docker CI run, scheduled advisory check, SBOM or verified build attestation. |
| N12 Dead/stale paths | Removed obsolete provider resolver, unsafe fragment/snippet logic and daemon-wide sweep. Fixed stale scenario count and health auth wiring. Other unverified legacy fixtures and UI browser-level checks remain. |

The original S1–S11 map to these changes: S1 ingress (N2/N10), S2 provider trust (N12; host egress open), S3 isolation (N2), S4 limits (N4), S5 images (N11), S6 redaction (N6), S7 lifecycle (N3), S8 schema/config (N2/N7), S9 browser catalog escaping (unchanged source-level mitigation, no browser test), S10 evidence (N5), and S11 verdict integrity (N1/N5).

## Actual verification

- All 14 tests passed with Unix-socket permission granted, including cancellation during provisioning. The managed sandbox blocked the Unix IPC test from listening; it passed outside that sandbox using synthetic tokens and both real-run flags disabled.
- The runner test exercised actual runner and agent functions but substituted the provider and container interfaces; no live model output or Docker verdict was measured.
- No Docker binary is installed on this Arch Linux host. No privileged software was installed, and Docker image builds, container isolation, daemon/identity denial, forced crash recovery and cleanup under load remain blocked. Administrator instructions are in [the architecture guide](./ARCHITECTURE.md).

## Release blockers

Prove the separate OS identities on a dedicated daemon; build and verify images, fixtures, provenance and SBOM; enforce host egress and watchdog-driven lifetime limits; test partial provisioning and forced-exit cleanup; instrument collector bounds and redaction; and add per-scenario task oracles and matched controls before publishing scores. No updated numeric score or benchmark result is implied by the tests.
