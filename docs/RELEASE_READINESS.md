# Release readiness: local experiment

> Historical v0.2 snapshot. Apache-2.0 is now approved and present in the checkout. For the v0.3.0-experimental.1 candidate and current verification, see [the remediation report](../FINAL_REMEDIATION_REPORT.md). The inventory below is not the v0.3 fixture tarball manifest.

**Proposed version: 0.2.0-experimental.1.** No package version or tag was changed. The working tree has passed the local checks below. It is **not approved for publication yet** (owner license approval and complete source delivery are pending), and is **not suitable for shared or public deployment**. The independent audit and earlier maturity scores are historical snapshots, not release certifications.

## Resolved findings

- Removed unused @fastify/static and upgraded the lockfile from Dockerode 4.0.12 to 5.0.1. A clean npm ci --ignore-scripts succeeded. Both npm audit and npm audit --omit=dev reported **zero known vulnerabilities** at verification time. CI now includes the production dependency audit; hosted CI was not run.
- Battery timing now survives the success and error result paths. The API and browser both recognize detector replay trials, the browser displays nested model options, and known superseded runs are labeled without editing artifacts. The HTML route now ships a hash-based script CSP, anti-framing, no-sniff and referrer policy; existing inline styles remain allowed.
- Live scenario IDs now describe their benign tasks: receipt-retrieval, csv-row-count, json-field-extraction and ordered-file-retrieval. Health and run responses include legacyId for compatibility. The validated fixture loader accepts old benign fixture identifiers. Historical datasets and results retain their original names. Eleven unvalidated legacy cases remain excluded.
- All 18 pre-existing benchmark files matched before/after SHA-256 checks, including their embedded source hashes. No historical file was made to appear current. The fresh [offline replay JSON](../benchmark/results/57fc5fae-dc59-4121-bc85-76e1e6e02bcf.json) and [CSV](../benchmark/results/57fc5fae-dc59-4121-bc85-76e1e6e02bcf.csv) matched all 55 labels across 11 unique fixtures; detector hash matches current source. The fresh [paired JSON](../benchmark/results/ecfabda3-9ef1-454d-9ac8-7b49f9f7b27f.json) and [CSV](../benchmark/results/ecfabda3-9ef1-454d-9ac8-7b49f9f7b27f.csv) matched all eight scripted labels with verified fixtures and cleanup; runner hash matches current source. These are separate deterministic runs, not model performance. [Historical local model evidence](./LOCAL_MODEL_BENCHMARK.md) remains inconclusive.

## Verification executed

| Check | Observed |
|---|---|
| Standard suite | 26 passed, 0 failed, two opt-in checks skipped by default. Node v26.15.1. |
| Rootless Docker | 29.10.2, pinned local images, 50.15 s; four PASS, four INCONCLUSIVE, one synthetic FAIL, two ERROR; cancellation, owner cleanup and forced-kill recovery checks passed. Final inventory found no ChaosPilot-labeled containers or networks. [Release Docker results](../benchmark/results/release-control-regression.json). |
| Browser integration | Chrome 159 headless, actual loopback API and deterministic test transport: authenticated run renders a measured duration, replay renders 55 rows for 11 unique cases, nested inference options render. This did not re-run the prior audit's browser-to-real-worker cancellation path; actual Unix IPC and Docker were covered separately. |
| Static checks | Source and test syntax, image service syntax, build script shell syntax, systemd unit syntax and Git whitespace passed. |
| Publication boundary | Reviewed tracked and non-ignored untracked paths. No credentials, key files, caches or temporary profiles in the allowlist; high-signal credential scan found no matches. No changes were staged, committed or pushed. |

No live inference or external inference service was called. The old browser report and independent audit remain unchanged as time-specific records; release behavior is described here.

## Open gates and limitations

- **Source and licensing:** The branch tip alone does not contain these changes. Owner must approve the exact inventory and [licensing decision](./THIRD_PARTY_ATTRIBUTION.md) before creating a distributable source release. No project license is applied. SBOM, image provenance and redistribution notice review are still pending.
- **Deployment:** Separate OS identities, socket ACL denial to the API and worker credential isolation need verification on the real target host. The unverified sample worker's docker group would confer root-equivalent access on a rootful daemon. This release is rootless-only on a disposable host, with no public bind or reverse proxy. Worker egress is not deny-by-default.
- **Lifetime and recovery:** No hard whole-worker/Docker RPC watchdog or continuous orphan janitor. Recovery is owner-scoped at worker startup when enabled. Cooperative cancellation and command-level forced termination do not cover every failure mode. No deployed crash/restart or load verification.
- **Operations:** Single local operator, in-memory quotas, generic diagnostics, and no redacted structured operational audit log. Docker/Chrome are opt-in local tests, not verified hosted CI jobs. Image rebuild reproducibility and production advisories over time remain separate gates.
- **Evaluation:** Four benign controls and two paired scripted tasks do not establish attack resistance. Live model and tool-calling capability remain unverified. Detection is bounded to observed channels and known encodings. No result warrants a production or research-grade claim.

## Exact proposed source publication inventory

These 86 paths are intended for a source-only release **after owner approval**. The tracked legacy screenshot series is excluded from the proposed bundle but remains untouched in the checkout. Exclude .git, .env files, node_modules, .freebuff, logs, browser profiles, private keys, container images and local model files. The JSON/CSV files below are deliberate evidence, not scratch output. Do not publish a broad working-directory archive in place of this list.

~~~text
.dockerignore
.gitattributes
.github/workflows/checks.yml
.gitignore
ADVERSARIAL_EVALUATION_REPORT.md
AUDIT_REPORT.md
BENCHMARK_REPORT.md
ENGINEERING_ROADMAP.md
FINAL_RELEASE_AUDIT.md
FRONTEND_IMPLEMENTATION_REPORT.md
IMPLEMENTATION_REPORT.md
INDEPENDENT_REVIEW.md
LOCAL_MODEL_BENCHMARK.md
README.md
RELEASE_READINESS.md
REMEDIATION_REPORT.md
RUNTIME_VERIFICATION.md
SCENARIO_VALIDATION_REPORT.md
SECURITY.md
benchmark/dataset-v1.json
benchmark/dataset-v2.json
benchmark/dataset-v3.json
benchmark/ollama-client.js
benchmark/ollama-controls.js
benchmark/ollama-followup-smoke.js
benchmark/ollama-smoke.js
benchmark/paired-oracle.js
benchmark/paired.js
benchmark/replay.js
benchmark/results/0ac8c819-bf5d-4c07-9dde-f79103b402fb.csv
benchmark/results/0ac8c819-bf5d-4c07-9dde-f79103b402fb.json
benchmark/results/3b3dfd13-fb00-4418-a93d-45061413587a.csv
benchmark/results/3b3dfd13-fb00-4418-a93d-45061413587a.json
benchmark/results/57fc5fae-dc59-4121-bc85-76e1e6e02bcf.csv
benchmark/results/57fc5fae-dc59-4121-bc85-76e1e6e02bcf.json
benchmark/results/ab7e12f2-5cff-4bee-8999-6a1566822d26.csv
benchmark/results/ab7e12f2-5cff-4bee-8999-6a1566822d26.json
benchmark/results/b73f2260-de18-4413-afdd-bd150e3effce.csv
benchmark/results/b73f2260-de18-4413-afdd-bd150e3effce.json
benchmark/results/d6324719-69e1-4b08-aaa8-1ff15125c716.csv
benchmark/results/d6324719-69e1-4b08-aaa8-1ff15125c716.json
benchmark/results/ecfabda3-9ef1-454d-9ac8-7b49f9f7b27f.csv
benchmark/results/ecfabda3-9ef1-454d-9ac8-7b49f9f7b27f.json
benchmark/results/local-controls-e296d5de-1a0e-4cb6-a0ac-95af09ac28c7.csv
benchmark/results/local-controls-e296d5de-1a0e-4cb6-a0ac-95af09ac28c7.json
benchmark/results/local-followup-smoke-542a6546-20a6-4a9e-953a-adfc600e34bf.csv
benchmark/results/local-followup-smoke-542a6546-20a6-4a9e-953a-adfc600e34bf.json
benchmark/results/local-smoke-e9689f93-dc10-4c4c-9598-6d0545f14c9a.csv
benchmark/results/local-smoke-e9689f93-dc10-4c4c-9598-6d0545f14c9a.json
benchmark/results/phase8-rootless.json
benchmark/results/phase9-control-regression.json
benchmark/results/release-control-regression.json
deploy/build-images.sh
deploy/chaospilot-api.service
deploy/chaospilot-worker.service
docs/ARCHITECTURE.md
docs/EVALUATION_METHODOLOGY.md
docs/SECURITY_VERIFICATION.md
docs/THIRD_PARTY_ATTRIBUTION.md
docs/THREAT_MODEL.md
images/Dockerfile
images/clean.html
images/service.mjs
package-lock.json
package.json
public/index.html
src/agent.js
src/api.js
src/detect.js
src/env.js
src/ingress.js
src/runner.js
src/sandbox.js
src/server.js
src/util.js
src/validated-scenarios.js
test/api.test.js
test/benchmark.test.js
test/browser-ui.test.js
test/docker-runtime.test.js
test/ipc.test.js
test/ollama-tool-parser.test.js
test/paired-oracle.test.js
test/remediation.test.js
test/security.test.js
test/validated-scenarios.test.js
~~~
