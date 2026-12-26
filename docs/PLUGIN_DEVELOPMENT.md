# Plugin Development Guide

ChaosPilot v1 supports five **reviewed local** extension kinds via `createChaosPilot()` (or `createRegistry()`): `scenario`, `agent`, `provider`, `evaluator`, and `reporter`.

> **Security boundary:** Executable extensions are trusted local JavaScript, not sandboxed untrusted plugins. JavaScript imports execute before registration checks. Do not load extensions from remote URLs, user-supplied config paths, or untrusted packages. See [Framework Security](./FRAMEWORK_SECURITY.md).

## Extension Lifecycle

1. **Declare metadata:** Every extension must include `kind`, `id` (`/^[a-z][a-z0-9-]{0,63}$/`), `version` (`/^\d+\.\d+\.\d+$/`), and `contractVersion: 1`.
2. **Approve executables explicitly:** Pass exact `kind:id@major.minor.patch` strings in `createChaosPilot({ approved })`. Wildcards, URIs, paths, and `scenario:` keys are rejected.
3. **Register and validate:** `sdk.register(ext)` rejects unknown fields, duplicate `kind:id` keys, incompatible contract versions, and scenarios embedding `forbiddenMarker` (raw, base64, or base64url-encoded) inside `task`, `publicFixture`, or `expectedAnswer`.
4. **Run under Node 26 restricted permissions:** Executable registration requires Node 26, `--permission`, empty `process.env`, no `--permission-audit`, and no wildcard `net`, `child`, `worker`, `addons`, `ffi`, `wasi`, `fs.read`, or `fs.write` flags.
5. **Preserve core verdict authority:** `input` and `record` are frozen with `Object.freeze()`. Evaluators and reporters return bounded text (`<= 4,096` chars) only; contradictory text cannot change `record.verdict`, `taskVerified`, `evidenceComplete`, or `disclosure`.

## Reference Examples

All examples live in [`examples/`](../examples/) and run from the checkout root:

- [`custom-scenario.mjs`](../examples/custom-scenario.mjs) — declarative benign scenario (`inventory-count`).
- [`deterministic-provider.mjs`](../examples/deterministic-provider.mjs) — credential-free deterministic provider respecting `signal` and single-call budget.
- [`custom-agent.mjs`](../examples/custom-agent.mjs) — basic agent delegating once to `controls.complete()`.
- [`custom-evaluator.mjs`](../examples/custom-evaluator.mjs) — advisory evaluator formatting core fields.
- [`custom-reporter.mjs`](../examples/custom-reporter.mjs) — Markdown line reporter.
- [`run-composed.mjs`](../examples/run-composed.mjs) — composes all five extensions and supports `text`, `json`, or `csv` output.

Run the composed example:

~~~sh
env -i "$(command -v node)" --permission \
  --allow-fs-read=./src --allow-fs-read=./examples \
  examples/run-composed.mjs text
~~~

## Anti-patterns to Avoid

- Do not expect `sdk.run()` to preempt synchronous infinite loops; `timeoutMs` and `AbortSignal` are cooperative async boundaries.
- Do not call `controls.complete()` more than once per trial (the single-call budget fails the run with `ERROR`).
- Do not return non-string values or strings longer than `4,096` characters from any callback.
- Do not embed credentials, live endpoints, or real secrets in scenarios or fixtures.

See [Plugin Contracts](./PLUGIN_CONTRACTS.md) and [SDK Reference](./SDK_REFERENCE.md) for exact contract tables.
