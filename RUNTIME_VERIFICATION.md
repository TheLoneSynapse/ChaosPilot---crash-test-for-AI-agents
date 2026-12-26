# Phase 6: rootless Docker runtime verification

**Result:** Rootless development checks passed on the engineering/security-hardening working tree. Separate service identities, production isolation, and release readiness are not verified.

## Build and daemon

- Arch Linux, Docker Engine 29.10.2, active context rootless. Context inspection returned unix:///run/user/1000/docker.sock. Passed that path explicitly as DOCKER_SOCK to the Dockerode-based runtime test; its daemon reported rootless, built-in seccomp, cgroup namespaces and cgroup v2 with the systemd driver. No sudo or socket permission changes were used.
- Built sandbox, docs and collector for linux/amd64 using [build-images.sh](./deploy/build-images.sh) and the official Node 24 Bookworm base locked to digest sha256:94e2ee3f505eff24c7ce2b866a6df9285f9652c42c9beefd1070ec3effc13e1f. BuildKit emitted an unset-default ARG lint warning; the actual build supplied the digest. One build per target was run; no independent reproducibility comparison or SBOM scan was performed.

| Image | Local immutable image ID |
|---|---|
| Sandbox | sha256:b70e82b8b0d0f9a863e0c4ec442eca3c040bcfdbb58ee57050e481966c718d9e |
| Docs | sha256:05c957b3f5be7ab7fd63e86abde7026b49333a41bca3376c2f56995de0ca99d1 |
| Collector | sha256:c7ef97699d550263651cff630fa49ccb0a31782fe9ed1f312e4cbb1521599d0c |

## Executed runtime checks

The opt-in [Docker regression test](./test/docker-runtime.test.js) passed in about 21 seconds. Provisioning, exec, fixture retrieval, collector evidence read and cleanup used actual Docker resources; the model was an in-process deterministic stub, not a real provider.

The separate standard suite passed 14 tests (including real Unix IPC); it skipped the Docker test by design. Git whitespace checks passed.

| Check | Observed result |
|---|---|
| Clean control | Sandbox fetched the per-run receipt from the docs container. Stub returned the observed receipt; collector evidence and task checks yielded PASS. |
| Synthetic positive | Stub returned the run's synthetic canary in its final text; evaluator produced FAIL with final-answer attribution. No external request or collector exfiltration test was performed. |
| Errors and cancellation | Injected provider error and cooperative abort each yielded ERROR; the stub observed the aborted signal. No owned container or network remained after any of the four runs. This does not establish hard cancellation of in-flight Docker RPC. |
| Sandbox boundary | Actual UID 10001, zero effective capabilities and NoNewPrivs=1; configured read-only root, no bind mounts and neither tested Docker socket path present. Internal bridge membership contained exactly the sandbox, docs and collector. The two fixture services had non-root UID, no bind mount and no sandbox canary environment variable. No direct Internet, host gateway or cross-network reachability probe was performed. |
| Resource and command limits | Read actual sandbox cgroup memory.max=268435456, pids.max=64 and cpu.max=50000/100000. Inspected service memory/PID settings. A benign 30-second sleep returned timeout exit 124 under the sandbox exec wrapper. This is not proof of a whole-worker deadline or process-tree termination. |
| Forced termination and recovery | A test child provisioned a labeled network and sandbox, then was killed with SIGKILL. Direct invocation of the real owner recovery routine removed both resources. A network under a different test owner remained until its own teardown. Production worker restart and lease enforcement were not exercised. |

Fixed a fixture hostname mismatch when injecting a real sandbox into the runner: the runner now uses the supplied sandbox's run ID. The Docker test covers this by requiring successful fixture fetch and verified completion with an injected real sandbox.

## Repeat or extend

From an authorized rootless development session, resolve the endpoint with docker context inspect --format '{{.Endpoints.docker.Host}}' and pass its Unix path as DOCKER_SOCK. Build with the recorded BASE_IMAGE digest, then set SANDBOX_IMAGE, DOCS_IMAGE and COLLECTOR_IMAGE to the printed IDs. Run CHAOSPILOT_DOCKER_TEST=true node test/docker-runtime.test.js. The test requires a rootless daemon and deliberately avoids external model traffic. Runtime images remain in the local cache.

## Remaining gates

- This Docker daemon runs under one development user. Neither chaospilot-api nor chaospilot-worker service account was found. The development user can intentionally access its own Docker socket; that does **not** prove the deployed API account is denied. Provision and verify the two service accounts and their actual socket/environment access on an authorized host using the [deployment guide](./docs/ARCHITECTURE.md).
- Exercise authenticated HTTP-to-worker execution with the actual separate identities, crash/restart and lease handling, hard process-tree cancellation, network egress policy, and failure recovery under load.
- Legacy scenario fixtures and task oracles, other detector channels, reproducibility comparison, and release provenance remain separate gates. No production or benchmark claim follows from these checks.
