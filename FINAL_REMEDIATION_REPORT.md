# Final framework remediation — v0.3.0-experimental.1

**Ready for reviewed local experimental use.** The working tree is not a published release. The fixture tarball remains private and Apache-2.0 licensed. No commit, push, publication or external inference was performed.

## Audit findings

| Finding | Resolution |
|---|---|
| F1 — package bloat | The [fixture pack script](./scripts/pack-fixture.mjs) stages the same representation, registry, CLI, SDK and detector code used by the checkout, with a separate manifest declaring no dependencies. Application dependencies remain in the root lockfile for the Docker/dashboard application. Pack the fixture via this script, not directly from the application root. |
| F2 — CI coverage | [CI](./.github/workflows/checks.yml) now runs Node 24 application/declarative checks and Node 26 executable framework checks. Node 26 also verifies a clean tarball consumer, strict TypeScript and repository/installed documentation links. Hosted runs were not triggered or observed here. |
| F3 — installation and engines | Node 24 or 26 is supported for the documented application/declarative paths; executable fixtures require Node 26. An empty-cache offline fixture install was demonstrated. Application dependencies and TypeScript verification tooling need registry access or an adequate cache. |
| F4 — release metadata | Bumped to 0.3.0-experimental.1; updated the [changelog](./CHANGELOG.md), installation references and experimental limitations. Marked the older release inventory as historical. |
| F5 — CLI behavior | Both validate and report reject symlink inputs with exact exit code 2; the underlying no-follow check is unchanged. Regression covers 0, 1, 2 and 3 via normal command cases and 130 via deterministic SIGINT event delivery to the CLI child process. No claim about timing of human keyboard interrupts during a fast fixture. |
| F6 — packaged links | Package uses a dedicated README and includes linked fixture examples and contracts. Application-only links in shared references become labeled plain text in the tarball; checkout documents retain their links. Both versions passed relative file-link checks. This is not an external URL or anchor availability audit. |
| F7 — stale guidance | Replaced UI key and provider URL advice with worker configuration wording; corrected the owner recovery reference. |
| F8 — export integrity | SDK documentation explicitly states export is consistency validation, not origin authentication or signed provenance. |
| F9 — production gates | Remain open; see below. |

## Measured package and install comparison

| Metric | v0.2 audit tarball, reinstalled | v0.3 fixture tarball |
|---|---:|---:|
| Compressed bytes | 23,100 | 19,998 |
| Installed packages (including ChaosPilot) | 117 | 1 |
| Installed node_modules disk usage | 69,072 KiB | 96 KiB |
| Runtime dependencies beyond ChaosPilot | 116 resolved packages | 0 |

The v0.3 measurement precedes installation of temporary TypeScript tooling. npm installed the actual packed tarball in a fresh temp project with an empty cache, offline mode and scripts disabled. The installed CLI and standalone SDK returned PASS without credentials or external inference.

## Actual verification

- Node 26.15.1: **39 passed**, two opt-in tests skipped in the standard command; no executable framework skips. Node 24.24.0: **35 passed**, four Node-26-only executable tests and two opt-in checks skipped.
- Separate rootless Docker regression passed in **34.6 seconds**; headless Chrome regression passed in **0.61 seconds**. These are deterministic harness and UI checks, not production or live-model evidence.
- Clean tarball consumer passed CLI, SDK and TypeScript 5.9.3 strict NodeNext checks. Installed documentation had 12 checked relative links and zero broken.
- Application npm audit and npm audit --omit=dev both reported zero vulnerabilities at verification time. Git whitespace checks passed. Benchmark files match HEAD byte-for-byte.

## Unresolved limitations

Reviewed local JavaScript only; Node permission checks are defense in depth, not a malicious-code sandbox. Cancellation is cooperative for callbacks and Docker workloads, not a whole-worker watchdog. Production API/worker identity and socket-denial testing, host egress enforcement, continuous orphan recovery, image SBOM and provenance, and hosted Docker/Chrome CI remain open. No runtime claims are made about live models, tool calling or injection resistance. Release publication and any package-name or private-status changes remain separate owner decisions.
