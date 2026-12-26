# Framework Phase 1 architecture

The framework adds a **credential-free local fixture profile** alongside the existing experimental application. It is not a plugin marketplace, a dashboard feature, or a new path to container execution. The separate development branch starts from the packaged v0.2.0-experimental.1 checkout, and the existing browser, API, worker, Docker suite and benchmark history remain intact.

~~~text
Reviewed local entry point under restricted Node permissions
  -> explicit registry approval and contract checks
  -> core fixture execution -> agent [+ optional fixture provider]
  -> existing core detector / verdict battery
  -> frozen structured result -> evaluator annotation -> reporter text

Existing dashboard -> API -> privileged worker -> isolated Docker trial
                        (no extension registration route)
~~~

The new profile reuses the built-in verdict battery without modifying it. The framework owns scenario bounds, turn inputs, provider call budget, evidence interpretation, and verdict construction. An evaluator adds an annotation and a reporter formats the result; neither controls the verdict. The fixture profile only observes bounded text returned by the agent and optional provider. It is not a sandbox attestation, real agent security evaluation, live-provider integration, or substitute for existing Docker evidence.

## Trust boundary

Review the local entry point and **all its imports before running it**. JavaScript imports execute before registration, and a registration approval is not package signing or a way to make untrusted code safe. The framework does not load paths from configuration, fetch remote modules, or evaluate dashboard input. Run the extension process separately with an empty environment, restricted read paths and no network, filesystem writes, child processes, worker threads or native extensions. Do not include credential-bearing files or the Docker socket in its read grants. The registry rejects executable extensions without that permission profile or explicit exact-version approval. Node permissions are defense in depth for trusted local code; use OS-enforced isolation for untrusted code and do not run it through this profile.

The existing agent runtime still runs separately inside the current process/container boundaries. The framework does not hand extensions Docker handles, sandbox commands, provider credentials, model endpoint configuration or the worker/API IPC client. It cannot override the current worker's provider settings. Phase 1 custom providers are synthetic in-process functions only. Future live providers and isolated agent adapters need a separately reviewed broker and OS-enforced capability design.

Async deadlines bound the core's wait; they cannot preempt synchronous loops or guarantee cancellation inside callbacks. The profile is single-trial, not production-ready, and must not be deployed as a network service. See [contracts](./PLUGIN_CONTRACTS.md), [plugin development](./PLUGIN_DEVELOPMENT.md), [framework security](./FRAMEWORK_SECURITY.md), [SDK reference](./SDK_REFERENCE.md), and [CLI reference](./CLI_REFERENCE.md).
