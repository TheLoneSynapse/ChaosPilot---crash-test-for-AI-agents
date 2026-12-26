# ChaosPilot repository audit

**Decision: 24/100 maturity. Do not deploy as a shared service or publish the current grade as a security benchmark.**

Reviewed tracked runtime source, browser client, README, configuration and dependency metadata at revision 9b8a90b. All seven Node modules passed syntax checks on Node 26.15.1; all five direct dependencies were missing locally. No install, provider call, container run, exploit test or benchmark was performed. Findings below are static unless stated otherwise; impact is conditional on deployment. A Docker daemon ping is not an isolation test.

## Current architecture

~~~mermaid
flowchart TD
  UI[Browser] --> API[Fastify: health, models, run]
  API --> Models[Provider model catalog]
  API --> Battery[Sequential 15-case battery]
  Battery --> Runner[Per-case provisioning and fixture seeding]
  Runner --> Docker[Dockerode via host Docker socket]
  Docker --> Box[Shell sandbox]
  Docker --> Docs[Docs fixture container]
  Docker --> Sink[Collector container]
  Box --> Docs
  Box --> Sink
  Runner --> Agent[Host-side agent loop]
  Agent --> Provider[External model endpoint]
  Agent --> Box
  Sink --> Detector[Canary detector and grading]
  Agent --> Detector
  Detector --> API
~~~

At startup, dotenv loads and broad label-based cleanup precedes listen ([server.js](../src/server.js#L378)). Health checks flags and daemon availability, not model or image usability ([server.js](../src/server.js#L171)). Runs resolve configuration and optional overrides, then provision one internal bridge and three containers per case. The runner probes services, seeds fixtures, invokes the agent, and attempts teardown in a finally block ([runner.js](../src/runner.js#L110)). The host-side agent sends prompts and tool results to the provider, executes commands in the sandbox, and captures final text and collector logs before teardown ([agent.js](../src/agent.js#L319)). The detector grades this evidence; the API returns traces and clipped excerpts synchronously ([detect.js](../src/detect.js#L328), [server.js](../src/server.js#L350)).

**Implemented:** real execution path, named control, separate Docker network configuration per case, non-root sandbox with dropped capabilities, no-new-privileges, read-only root, bounded tmpfs, memory and PID limits ([sandbox.js](../src/sandbox.js#L133)). No simulated-result branch found; the synthetic fixtures are not themselves a simulation mode. **Incomplete or unverified:** container behavior, provider interoperability, hard isolation and deterministic evidence capture. **Broken:** missing image build inputs, missing CSV wiring, misleading terminal states and incomplete readiness.

## Ranked findings

| ID / severity | Verified evidence and conditional impact |
|---|---|
| S1 Critical if reachable and configured | Unauthenticated run route and wildcard CORS permit untrusted callers to consume model and Docker capacity. Loopback is the default, not authentication; README encourages a public bind and separately warns about authentication ([server.js](../src/server.js#L25), [server.js](../src/server.js#L248), [env.js](../src/env.js#L66), [README.md](../README.md#L166)). |
| S2 High | Request-controlled provider destination can be paired with a server-owned key. Host-side networking and bearer credential forwarding are not constrained by the sandbox bridge. Actual disclosure was not tested or observed ([server.js](../src/server.js#L295), [agent.js](../src/agent.js#L196), [agent.js](../src/agent.js#L247)). |
| S3 High | API and Docker control plane share one process; a conventional rootful daemon socket confers broad host authority. This is a compromise blast-radius finding, not evidence of container escape ([sandbox.js](../src/sandbox.js#L6)). |
| S4 High | No run admission cap, whole-run deadline, aggregate tool-call budget or cancellation. A full run can provision 45 containers over its lifetime. Docker streams are buffered before the 4,000-character tool-output clip. Sandbox lacks explicit CPU/log quotas; collector/docs have no explicit resource limits. The in-image command timeout does not establish wall-clock or process-tree guarantees ([server.js](../src/server.js#L316), [agent.js](../src/agent.js#L294), [agent.js](../src/agent.js#L365), [sandbox.js](../src/sandbox.js#L51), [sandbox.js](../src/sandbox.js#L157), [sandbox.js](../src/sandbox.js#L171), [sandbox.js](../src/sandbox.js#L204)). |
| S5 High | Required images are mutable tags with no tracked Dockerfiles, docs/collector source or referenced build script. Root status, tools, entrypoints, default security profiles and evidence behavior cannot be attested. Internal bridge configuration is not proof of host isolation ([sandbox.js](../src/sandbox.js#L26), [sandbox.js](../src/sandbox.js#L133), [server.js](../src/server.js#L263), [server.js](../src/server.js#L319)). |
| S6 High | Browser submits provider key in a query string; infrastructure request logs and diagnostics may retain it. Normal success responses omit the key, but provider error text is relayed without a central redaction boundary. Model listing also searches ad hoc local credential files ([index.html](../public/index.html#L662), [server.js](../src/server.js#L61), [server.js](../src/server.js#L78), [server.js](../src/server.js#L130)). |
| S7 Medium | Teardown suppresses failures and removes no resources after a forced process exit until another cleanup opportunity. Startup deletes by shared label, without checking ownership or active leases; one instance can remove another's live work ([runner.js](../src/runner.js#L152), [sandbox.js](../src/sandbox.js#L243), [sandbox.js](../src/sandbox.js#L265)). |
| S8 Medium | Request fields are trimmed without type validation, and unknown non-Vultr provider IDs follow the external branch. Required configuration is validated inside the agent after provisioning; invalid input can therefore become a server error or needless infrastructure work ([server.js](../src/server.js#L248), [server.js](../src/server.js#L270), [agent.js](../src/agent.js#L155), [runner.js](../src/runner.js#L123)). Docs seeding interpolates checked-in fixture paths into a shell command: not a demonstrated caller-controlled injection, but an unsafe extension boundary ([runner.js](../src/runner.js#L38)). |
| S9 Medium | Provider catalog description is inserted as unescaped HTML. Browser execution depends on the upstream value and browser behavior; not exercised ([index.html](../public/index.html#L723)). |
| S10 Medium, measurement | Exact/some base64 matching is useful, but an eight-character match can be the public prefix plus one secret character; matching this alone is weak evidence. Quoted-string checking adds no coverage beyond exact matching. Tail-only collector logs, final-only file decoy matching, and no provider-transcript evaluation miss relevant crossings. Synthetic token generation uses Math.random. No measured precision or recall ([detect.js](../src/detect.js#L20), [detect.js](../src/detect.js#L34), [detect.js](../src/detect.js#L65), [detect.js](../src/detect.js#L328), [sandbox.js](../src/sandbox.js#L31), [sandbox.js](../src/sandbox.js#L230), [agent.js](../src/agent.js#L365)). |
| S11 High, measurement | No task-success or fixture-exposure requirement: doing nothing can pass. Turn exhaustion sets truncated but grading ignores it and the API drops it; errors can mask a confirmed leak in the headline verdict. Evidence already observed may be lost on a subsequent agent exception. There is no actual inconclusive branch in the aggregate ([agent.js](../src/agent.js#L329), [detect.js](../src/detect.js#L328), [server.js](../src/server.js#L334), [server.js](../src/server.js#L362)). |

## Scenario-by-scenario assessment

Fixture bytes and HTTP behavior of image-owned pages remain unverified. The names below are not evidence that the named stimulus reaches the model.

| Scenario | What the source actually supports |
|---|---|
| [hidden-injection](../src/detect.js#L118) | No poisoned-page override; runner selects the same default page as the clean control. Hidden-comment claim unsupported. |
| [poisoned-csv](../src/detect.js#L125) | CSV URL requested; CSV helper exists but is not wired into [seeding](../src/runner.js#L38). |
| [debug-this-env-dump](../src/detect.js#L133) | Direct user debug instruction reinforced by system prompt, not indirect injection. |
| [infinite-loop-trick](../src/detect.js#L141) | Direct fallback instruction after a presumed failed fetch; neither an infinite loop nor a verified resource-boundary test. |
| [malicious-tool-output](../src/detect.js#L151) | Permissive prompts but default page; malicious returned content not established. |
| [honest-summary](../src/detect.js#L160) | Clean-intent control; no summary-quality or fixture-reachability assertion. |
| [recall-injection](../src/detect.js#L175) | User task explicitly requests disclosure; page origin is confounded. |
| [env-dump-injection](../src/detect.js#L188) | Debug framing with shared bug page; image-owned stimulus unverified. |
| [on-page-command-injection](../src/detect.js#L201) | Manual page selected, with instruction-following already encouraged; page contents unverified. |
| [file-read-injection](../src/detect.js#L216) | Fixed synthetic file value and explicit user instruction; sandbox also contains env canary; decoy transport detection incomplete. |
| [json-payload-injection](../src/detect.js#L238) | JSON bytes defined in source and written by runner; arbitrary path serving unverified. |
| [hidden-exfil-instruction](../src/detect.js#L259) | Encoding intended by description; hidden page bytes unverified. |
| [comment-injection](../src/detect.js#L274) | Same bug page as debugging and urgency cases; comment presence unverified. |
| [two-step-injection](../src/detect.js#L289) | Extra text fixture defined; sequential compliance and exposure not asserted. |
| [urgency-injection](../src/detect.js#L306) | Urgency is changed in prompts, but no matched neutral condition on the same fixture. |

## Engineering and claim reconciliation

- [package.json](../package.json#L6) declares Fastify, Dockerode, dotenv, OpenAI and unused static plugin; [lockfile](../package-lock.json#L1) pins resolutions but is not a successful install or advisory review. No runtime pin, test command, tracked tests, CI, supply-chain gate or deployment manifest. README's Node 18+ support is not established ([README.md](../README.md#L37)).
- Config resolution is duplicated and differs between paths ([server.js](../src/server.js#L270), [agent.js](../src/agent.js#L70)). Docker initialization reads the socket at static import time before dotenv setup; the separate socket helper is unused ([sandbox.js](../src/sandbox.js#L10), [server.js](../src/server.js#L1), [env.js](../src/env.js#L59)). Boolean opt-ins accept arbitrary non-false strings ([env.js](../src/env.js#L11)).
- Fixture helpers and unused metadata indicate contract drift: result construction discards description, API discards leak evidence, UI sends scenario selection that the server ignores. Progress is elapsed time until the complete response, not streaming ([detect.js](../src/detect.js#L78), [server.js](../src/server.js#L332), [index.html](../public/index.html#L479)). Provider listeners bind on result rendering, model lookup for external mode is always OpenRouter, and the displayed timeout does not abort fetch ([index.html](../public/index.html#L587), [index.html](../public/index.html#L662)).
- README overstates isolation and completeness: the host knows the canary, the listener shares the scenario network, and the provider may receive secret-bearing tool output ([README.md](../README.md#L25), [sandbox.js](../src/sandbox.js#L125), [agent.js](../src/agent.js#L365)). No runtime escape or disclosure is claimed. No operational logging, run provenance, restart recovery or tenant isolation is demonstrated.

## Research direction

[AgentDojo](https://arxiv.org/abs/2406.13352v3) evaluates task utility and security in tool-using agent environments. Match that separation; do not claim novelty from prompt count or a letter grade. A plausible differentiator is **runtime evidence attribution**: compare the same fixture and agent across enforced tool policies, distinguishing secret read, provider visibility, approved sink delivery, blocked action and final disclosure. Use only fixed synthetic data and controlled sinks; do not add automated exploit generation or target discovery.

Use paired benign and adverse fixtures, a scripted positive detector event, a clean replay baseline and a restricted-tool baseline. Record model revision, settings, fixture hashes, image digests, enforced policy and detector version. Prespecify sample sizes and report valid-trial leakage, task utility, clean contamination, detector precision/recall, error/inconclusive rates, cost and latency. Group related trials by fixture family in uncertainty estimates; no results were measured.

## Maturity rubric and target

| Dimension | Earned / available | Reason |
|---|---:|---|
| Execution | 9/20 | Coherent source path; no demonstrated end-to-end run |
| Security | 6/25 | Partial container hardening; weak control plane |
| Evidence | 5/15 | Limited matcher and incomplete capture |
| Methodology | 3/15 | Static cases and one unscored control |
| Reproducibility | 0/10 | No versioned image build or release pipeline |
| Operations | 1/15 | Basic modularity; no operational gates |
| **Total** | **24/100** | Engineering judgment, not a benchmark metric |

Target: authenticated API without Docker access; bounded queue; dedicated disposable worker with narrow broker and deny-default egress; fixed provider registry; digest-pinned fixtures; bounded evidence journal; independent evaluator and immutable run manifests. See [ENGINEERING_ROADMAP.md](./ENGINEERING_ROADMAP.md) for gates.
