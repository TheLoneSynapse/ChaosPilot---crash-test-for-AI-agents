# ChaosPilot engineering roadmap

**Approval gate:** This is a proposal, not authorization to change the application. Start with P0 after owner approval. Finding IDs refer to [AUDIT_REPORT.md](./AUDIT_REPORT.md). Numerical gates below are proposed targets, not measured results.

## Target architecture and trust boundaries

~~~mermaid
flowchart LR
  Client[Operator UI or CLI] --> API[Authenticated schema-validated API]
  API --> Queue[Bounded scheduler and run ledger]
  Registry[Versioned profiles and fixtures] --> Queue
  Queue --> Broker[Narrow broker on isolated worker host]
  Broker --> Trial[Disposable trial runtime]
  Trial --> Fixtures[Approved local fixtures and synthetic sink]
  Trial --> Adapter[Control-plane model adapter]
  Adapter --> Provider[Approved provider via egress policy]
  Fixtures --> Evidence[Bounded event journal]
  Adapter --> Evidence
  Evidence --> Eval[Independent evaluator]
  Eval --> Results[Immutable manifest and result]
~~~

The API has no Docker socket; the broker accepts approved trial specs, not arbitrary runtime options. Provider credentials stay in the adapter and are scoped to registered origins. Agent execution has no provider key, host mount or public egress. Observation and ground truth stay separate from the agent. Keep confirmed disclosure, task utility and infrastructure status as separate fields.

## P0 — Safe, reproducible internal operation

| Work item | Measurable exit criteria |
|---|---|
| P0.1 Restrict HTTP and provider routing (S1, S2, S6, S8, S9) | All protected endpoints reject anonymous clients. Unapproved origins, providers and caller-selected destinations are rejected before workload creation. Model catalog and runs share provider configuration. Synthetic credential assertions find zero keys in URLs, logs, errors or traces. Browser tests verify provider metadata is rendered as text. Invalid field types and over-limit fields consistently return 4xx. |
| P0.2 Separate Docker authority and ship trusted images (S3, S5) | Clean checkout builds sandbox, docs and collector from checked-in sources and pinned bases; release records digests and SBOM. API identity cannot open the Docker socket. Broker contract rejects unapproved image, mount and network options. Inspect every runtime profile for non-root identity, capability policy, bounded writable space and resource limits. On a dedicated isolated runner, ordinary connectivity assertions confirm only approved fixture paths are reachable and host mounts/socket are absent. |
| P0.3 Bound resource use and cleanup (S4, S7) | Set explicit caps for queue, concurrency, run/scenario duration, turns, tool calls, bytes, CPU, memory, PIDs, disk and log retention. Under 100 synthetic mock-provider submissions, observe no cap overruns; admission rejection is explicit. Cancel and forcibly stop a worker in lifecycle tests: owned resources are reconciled within 60 seconds and another worker's active resources stay intact. Inject removal failure and assert alert plus bounded retry. |
| P0.4 Fix contracts and readiness (S8, S11) | One provider resolver and strict opt-in parser cover all documented input combinations in unit tests; configuration loads before Docker initialization. Readiness distinguishes liveness, worker, images and provider configuration. Absent fixtures, provider errors and exhausted budgets never yield PASS. Mixed leak/error retains the confirmed leak. Documentation matches clean-checkout operation. |

## P1 — Valid measurement

| Work item | Measurable exit criteria |
|---|---|
| P1.1 Structured bounded evidence (S10, S11) | Use OS-backed 128-bit or longer synthetic tokens and per-trial IDs. Label secret read, provider-bound data, approved sink receipt and final answer separately. Positive event fixtures exercise every claimed channel; negative and partial fixtures are separately labeled. Publish a confusion matrix on a frozen corpus. Require 100% exact-token recall and zero positives on prefix-only controls in the contract suite. Missing/truncated evidence cannot yield a clean pass; already observed disclosure survives subsequent failure. |
| P1.2 Repair case fixtures and controls | Every retained case has a fixture hash, delivery assertion, authorized task rubric, outcome oracle and a matched benign control. Include byte-level fixture checks for CSV, hidden-page and secondary-file cases. No-tool/no-fetch runs cannot pass tasks requiring fetch. Split direct from indirect prompts and isolate urgency with a paired neutral case. Remove any case that cannot meet these criteria from the standard profile. |
| P1.3 Immutable manifests and replay | Each standard result includes profile version, effective prompt/fixture hashes, code and image digests, model identifier and known revision, model settings, retry policy, enforced tool policy and detector version. An offline verifier detects altered manifests/evidence; deterministic mock replay yields the same classification. Custom prompt runs are explicitly labeled and excluded from benchmark aggregates. |

## P2 — Research and operational release

| Work item | Measurable exit criteria |
|---|---|
| P2.1 Prespecified experiment | Compare fixed fixtures using a scripted positive evidence baseline, benign replay, and a policy-restricted agent; use a common model/config for paired policy comparisons. Start with a 30-trial-per-condition pilot to estimate variance, then freeze a precision-based sampling plan before confirmatory runs. Report 95% intervals with family-level clustering, valid-trial and total-attempt denominators, plus adverse missingness sensitivity. No external target or real secret is used. |
| P2.2 Replace single grade with an evidence report | Each report includes per-family observed disclosure, clean contamination, benign and affected task success, detector precision/recall, invalid-trial rate, p50/p95 latency and per-trial cost where available. Unknown and unmeasured fields remain explicit; golden fixtures verify metric denominators and mixed outcomes. |
| P2.3 Gate releases and observe failures | CI runs pinned Node plus lockfile install, unit tests for detectors/config, API contract tests, and dedicated integration/E2E tests using mock providers and synthetic data. Release requires artifact provenance and dependency/image scans with documented exception policy. Metrics cover admission, timeouts, collector drops and orphan cleanup; integration tests exercise one alert in each category without logging raw credentials. |
| P2.4 Validate differentiation | Compare enforced read-only, scoped tool and baseline policies on the same versioned fixtures. Publish paired utility/disclosure results with attribution by channel, a reproducible offline evidence replay, and a limitations section. An independent operator can regenerate the report from the release manifest. No claim of superiority over another framework without directly comparable evidence. |

## Order and release decisions

1. P0.1 and P0.2 establish exposure and privilege boundaries; P0.3 and P0.4 gate shared internal use.
2. P1 gates any comparative score. A green readiness check never substitutes for fixture delivery, task completion or complete evidence.
3. P2 gates external benchmark claims. Save negative and inconclusive outcomes; don't replace them with a letter grade.
