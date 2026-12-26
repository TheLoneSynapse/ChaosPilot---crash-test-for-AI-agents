# Phase 2 implementation report

**Remediation update:** This report preserves the earlier phase baseline. The subsequent independent-review changes, 14-test run, Docker prerequisites and remaining release blockers are recorded in [REMEDIATION_REPORT.md](./REMEDIATION_REPORT.md). The earlier maturity score is not a current readiness claim.

**Status: partial hardening, not production-ready.** Local branch: engineering/security-hardening.

| Finding | Status |
|---|---|
| S1 | Loopback-only API, authenticated run/catalog, fixed-window quota and independent single-run worker admission implemented. HTTP integration passed using fake worker transport. |
| S2 | Request-selected URLs/keys rejected; catalog and run use operator configuration and no redirects. Host-level egress enforcement remains open. |
| S3 | Public process no longer imports Docker code; worker uses Unix IPC. OS-identity separation is a deployment requirement and not verified here. |
| S4 | Added admission, provider/relay deadlines, tool count and stream-memory bounds, CPU and log quotas. No hard whole-worker cancellation, scenario deadline, or verified disk/process-tree budget. |
| S5 | Require local digest/image IDs and inspect presence before admission. No reproducible fixture/image supply chain, SBOM or behavioral readiness. |
| S6 | Removed query and body credential inputs, ad hoc key-file lookup and raw run evidence from public responses. Full logging/redaction integration verification pending. |
| S7 | Removed destructive daemon-wide startup sweep, reports teardown failures. No durable owner lease, retrying janitor, or forced-exit recovery. |
| S8 | Input validation and provider enum added; strict run flags. Docs fixture seeding and early Docker initialization remain open. |
| S9 | Escaped catalog description markup. Browser regression test pending. |
| S10 | Random 128-bit canaries, no weak fragment matches, file decoy checked in collector and answer. Detector completeness and evidence transport remain open. |
| S11 | Confirmed leaks outrank errors across trials, unchecked clean outcomes are inconclusive, and explicit completion and completeness are required. Live task oracle and evidence attestation are missing; same-trial errors can still lose evidence. |

## Changed files

- [package.json](../package.json), [api.js](../src/api.js), [ingress.js](../src/ingress.js), [server.js](../src/server.js): entry points, authorization, transport, workload admission and provider routing.
- [agent.js](../src/agent.js), [sandbox.js](../src/sandbox.js), [env.js](../src/env.js), [detect.js](../src/detect.js): bounds, flags, cleanup and verdict safety.
- [index.html](../public/index.html): request wiring, result labels and escaped provider text; no visual redesign.
- [security.test.js](../test/security.test.js), [api.test.js](../test/api.test.js), [checks.yml](../.github/workflows/checks.yml): test and CI entry points.
- [SECURITY.md](../SECURITY.md), [ARCHITECTURE.md](./ARCHITECTURE.md), [SECURITY_VERIFICATION.md](./SECURITY_VERIFICATION.md), and this report: operational boundaries and verification.

## Verification and maturity

Lockfile installation with scripts disabled succeeded. Local Node tests passed (five unit cases and two HTTP integration cases); source syntax and Git whitespace checks passed. Docker was unavailable; no Docker isolation, lifecycle, provider or benchmark run was performed. GitHub Actions was not run remotely.

**32/100**, using the audit rubric: execution 9/20 (no end-to-end execution); security 10/25 (safer ingress and process boundary, runtime isolation unproven); evidence 6/15 (conservative verdicts, no live attestation); methodology 3/15 (unchanged designs); reproducibility 1/10 (CI definition, missing images); operations 3/15 (admission/limits and basic tests, no recovery). No figures are benchmark measurements.
