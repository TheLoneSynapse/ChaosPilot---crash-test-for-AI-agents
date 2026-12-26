# Local extension contracts v1

Import createRegistry and runLocalFixture from [the framework entry point](../src/framework/index.js) in a separate local script. The entry point is a repository API, not a published npm package. No changes to core files are needed.

Every extension declares kind, id, version (numeric major.minor.patch), and contractVersion (currently integer 1). IDs are lowercase, start with a letter, and allow digits and hyphens, up to 64 characters. Kind and ID form the unique key; multiple versions of the same key cannot coexist in one registry. An incompatible version, duplicate key, missing callback, missing approval or invalid scenario fails visibly. Executable registrations require approval of the exact kind:id@version.

| Kind | Contract |
|---|---|
| scenario | Declarative task, publicFixture, expectedAnswer and forbiddenMarker strings. Task ≤2,048 characters; public data and answer ≤4,096. The marker must be synthetic and absent from the public inputs and legitimate answer. The core uses exact final-answer equality. |
| agent | run(input, controls) returns a string or a promise of a string. Input is frozen and contains only task and publicFixture. Controls exposes a signal and zero-argument complete(). |
| provider | Optional complete(input, signal) returns text. The core permits a single call with the original public input; agent-supplied overrides are not accepted. |
| evaluator | evaluate(record) returns an advisory annotation. The structured record is frozen and excludes raw output and the marker. |
| reporter | report(record, annotation) returns display text; treat that text as untrusted. The structured verdict is authoritative even if printed text disagrees. |

runLocalFixture resolves registered IDs before beginning. Execution, annotation and rendering each get a 1–5,000 ms asynchronous wait budget (default 1,000 ms). A thrown or timed-out agent produces ERROR unless disclosure is already available, which takes precedence. The core marks an incomplete provider observation as unavailable, not clean. Evaluator or reporter errors are surfaced separately and attach the immutable core result as the error cause. No extension response may exceed 4,096 characters.

## Run the reviewed reference

From the checkout root on Linux with Node 26, review the [reference entry point](../examples/fixture-extension.js), then explicitly approve its four executable registrations:

~~~sh
env -i "$(command -v node)" --permission \
  --allow-fs-read=./src --allow-fs-read=./examples \
  examples/fixture-extension.js \
  provider:fixture-echo@1.0.0 agent:fixture-agent@1.0.0 \
  evaluator:fixture-note@1.0.0 reporter:fixture-text@1.0.0
~~~

Expected output: **color: PASS — Exact answer observed**. For your own script, grant reads only to reviewed source needed for imports; do not grant access to the whole host or add network, subprocess, write or addon flags. The launch mode is mandatory for executable extensions. Declaring and validating a scenario alone does not execute code. Agent and provider callbacks are trusted local extension code, not model-controlled scripts.
