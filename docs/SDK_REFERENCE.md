# ChaosPilot SDK v1

Import from the single public ESM entry point, `chaospilot` (or `./src/framework/sdk.js` inside a checkout). The local package includes [TypeScript declarations](../src/framework/sdk.d.ts); it remains `"private": true` and is not published. `SDK_VERSION` identifies the facade and `CONTRACT_VERSION` identifies the extension contract (both currently `1`).

Use the dependency-free fixture tarball produced by the packaging script, not the full application directory. Report export validates shape and consistency only; it does not authenticate a record's origin or provide signed evidence.

## Function Signatures

| Export | Behavior |
|---|---|
| `createChaosPilot(options?: { approved?: string[] }): ChaosPilot` | Creates an independent registry. Every `approved` string must match `/^(?:agent\|provider\|evaluator\|reporter):[a-z][a-z0-9-]{0,63}@\d+\.\d+\.\d+$/` (no wildcards, URIs, paths, or `scenario:` keys). |
| `sdk.register(extension: Extension): void` | Registers reviewed local code or a declarative scenario. Rejects non-objects/arrays, incompatible `contractVersion !== 1`, unsupported fields, duplicates, unapproved executables, and raw/base64/base64url `forbiddenMarker` leaks inside scenario inputs. |
| `sdk.validate(config: FixtureConfig): Readonly<FixtureConfig>` | Validates IDs for `scenario`, `agent`, `evaluator`, `reporter`, optional `provider`, and optional `timeoutMs` (`1–5000`, default `1000`). Rejects unknown keys with `ChaosPilotError('INVALID_CONFIG')`. |
| `await sdk.run(config: FixtureConfig, options?: { signal?: AbortSignal })` | Validates first, executes under cooperative deadline/abort, and returns frozen `{ record, annotation, rendered }`. Only the core sets `verdict`, `taskVerified`, `evidenceComplete`, and `disclosure`. |
| `exportReport(record: FixtureRecord, format?: 'json' \| 'csv'): string` | Serializes only the 7 v1 structured fields (`scope`, `scenario`, `version`, `verdict`, `taskVerified`, `evidenceComplete`, `disclosure`). Strips extra properties and rejects `null`, invalid formats, or semantically contradictory verdicts (`PASS` with `disclosure: true` or `evidenceComplete: false`; `FAIL` with `disclosure: false`; `ERROR`/`INCONCLUSIVE` with `disclosure: true`). |

## Error Codes (`ChaosPilotError`)

- `INVALID_CONFIG` — bad config shape, unregistered ID, invalid `timeoutMs`, invalid `signal`, unsupported export format, or inconsistent `FixtureRecord`.
- `CANCELLED` — caller's `AbortSignal` aborted before or during execution.
- `EXECUTION` — evaluator or reporter failed/timed out (attaches immutable core `record` as `error.cause`). Agent failures or deadlines normally produce a structured `ERROR` verdict (confirmed disclosure still yields `FAIL`).

## Runnable Examples

- JavaScript consumer: [`examples/sdk-consumer/run.mjs`](../examples/sdk-consumer/run.mjs)
- TypeScript consumer (Node 26 native `.mts`): [`examples/sdk-consumer/typescript-example.mts`](../examples/sdk-consumer/typescript-example.mts)
- TypeScript declaration check: [`examples/sdk-consumer/typecheck.mts`](../examples/sdk-consumer/typecheck.mts)
- Composed five-extension repo example: [`examples/run-composed.mjs`](../examples/run-composed.mjs)

See [Quick Start](./QUICKSTART.md), [Configuration Reference](./CONFIGURATION.md), and [Framework Security](./FRAMEWORK_SECURITY.md).
