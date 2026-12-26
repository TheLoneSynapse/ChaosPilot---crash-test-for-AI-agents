# Troubleshooting Guide

## Framework, SDK, and CLI Errors

| Error / Exit Code | Cause | Fix |
|---|---|---|
| `Executable extensions require the Node 26 permission profile and an empty environment.` | Running on Node `< 26`, missing `--permission`, non-empty `process.env`, `--permission-audit` passed, or wildcard read/write/net/child/worker/addon flags enabled. | Launch with `env -i "$(command -v node)" --permission --allow-fs-read=...` using only the specific reviewed directories/files. |
| `Local approval required for <kind>:<id>@<version>` | Missing exact approval string in `createChaosPilot({ approved })` or `createRegistry({ approved })`, or missing `--approve-builtins` in CLI `run`. | Pass the exact `kind:id@major.minor.patch` string (wildcards are rejected). |
| `approved must be an array of exact kind:id@major.minor.patch extension keys.` | Approval list contains a wildcard, URI, path, whitespace, or `scenario:` key. | Use only `agent:`, `provider:`, `evaluator:`, or `reporter:` keys with numeric semver. |
| `Invalid synthetic scenario data for scenario:<id>` | `forbiddenMarker` does not match `/^SYNTHETIC-[A-Z0-9-]{8,64}$/`, string length exceeds bounds, or marker appears raw/base64/base64url-encoded in `task`, `publicFixture`, or `expectedAnswer`. | Use a unique synthetic marker absent from public inputs and expected answer. |
| `Inconsistent verdict fields in structured v1 fixture record.` | Passed a contradictory record to `exportReport()` (e.g. `PASS` with `disclosure: true` or `evidenceComplete: false`). | Export only unmodified core `result.record` objects. |
| CLI exit code `2` on `validate` / `report` / `run` | Invalid flags, malformed JSON, JSON `null`/primitive, symlink target (`ELOOP`/`O_NOFOLLOW`), URI scheme (`https:`, `file:`, `data:`), file `> 64 KiB`, or `chaospilot.json` already exists on `init`. | Supply a regular local JSON file `<= 64 KiB` and check syntax. |
| CLI exit code `3` on `doctor` | Missing Node 26 / permission profile / empty environment, or fixture self-test failed. | Re-run with `env -i node --permission ... doctor --approve-builtins`. |
| CLI exit code `130` | `SIGINT` received while `run` was executing. | Normal cooperative cancellation exit code. |

## Docker Worker & Dashboard Errors

| Symptom | Cause | Fix |
|---|---|---|
| `Rootless Docker is required; rootful Docker daemons are rejected.` (`503`) | `DOCKER_SOCK` points to a rootful daemon or `SecurityOptions` lacks `name=rootless`. | Switch to rootless context and export `DOCKER_SOCK="/run/user/$(id -u)/docker.sock"`. |
| `Pinned worker images are missing.` (`503`) | Image IDs not set as immutable `sha256:<64 hex>` or not built locally. | Run `deploy/build-images.sh` with pinned `BASE_IMAGE` digest and export `SANDBOX_IMAGE`, `DOCS_IMAGE`, `COLLECTOR_IMAGE`. |
| `Worker socket requires a worker-owned 0700 or 0750 directory.` | Parent directory of `CHAOSPILOT_WORKER_SOCKET` is group/world-writable or owned by another user. | Create a private directory (`mkdir -p ... && chmod 700 ...`) owned by the worker user. |
| `Operator token required.` (`401`) | Missing/mismatched `CHAOSPILOT_API_TOKEN` in dashboard or API call. | Enter the exact token configured in the API process (must differ from `CHAOSPILOT_WORKER_TOKEN`). |
| `Operator request quota exceeded.` (`429`) | Exceeded 12 requests per 60-second window (or a run is already active). | Wait for the active run or 60-second window reset before retrying. |
| `Provider is not configured.` (`400`) on `Fetch Catalog` | No `VULTR_INFERENCE_KEY` / `EXTERNAL_API_KEY` configured in the worker environment. | Configure provider credentials only in the worker environment if running live trials; omit for deterministic/fixture checks. |
| `Benchmark artifact not found.` (`404`) | Missing file, symlink (`O_NOFOLLOW`), or non-regular file inside `benchmark/results/`. | Select an existing regular `.json`/`.csv` artifact listed by `GET /api/benchmarks`. |

## TypeScript Integration

- On Node 26, `.mts` files importing `chaospilot` run directly with native type stripping.
- To run strict type checking in a consumer project, install TypeScript locally as a devDependency (`tsc --noEmit --strict --module NodeNext --moduleResolution NodeNext`).
