# Security verification

## Checks available

- npm test: dependency-free tests check bearer-token matching, schema rejection, trusted provider resolution, exact/base64 and fragment detector behavior, and all four trial verdicts.
- HTTP injection checks cover auth, schema, quota and admission. The Linux IPC test starts the actual worker with real-run flags disabled, verifies socket mode and checks distinct credentials. On environments that block Unix socket binds, run it where local IPC is permitted.
- node --check: syntax validation for the server modules.
- The GitHub workflow installs lockfile dependencies without lifecycle scripts, checks syntax and runs tests.

## Required before wider operation

- Verify the separate deployed identities and that the API identity cannot open the Docker socket; the Linux IPC test runs under one test identity.
- On an isolated disposable daemon, inspect all three image profiles and run ordinary fixture reachability, resource profile and cleanup assertions. Verify cleanup after cancellation, worker loss and injected infrastructure failure.
- Build and attest all images from a clean checkout. Verify image readiness and fixture bytes before a trial.
- Validate independent task and evidence attestations with matched clean and synthetic positive controls. Measure precision/recall only against a frozen labeled corpus; current checks are not benchmark results.
