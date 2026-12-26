# ChaosPilot CLI

Use the npm-installed `chaospilot` executable or run `node src/framework/cli.js` in the checkout. The CLI is **fixture-only**: it does not start the browser dashboard/API, contact Docker, call LLM providers, or dynamically load plugin code.

## Commands

| Command | Behavior |
|---|---|
| `chaospilot init` | Writes one credential-free `chaospilot.json` exclusively (`flag: 'wx'`) in the current directory; never overwrites an existing file. |
| `chaospilot doctor [--approve-builtins]` | Emits JSON listing missing runtime prerequisites, configured-but-unprobed optional `DOCKER_SOCK` / `CHAOSPILOT_WORKER_SOCKET`, and verified fixture status only when `--approve-builtins` passes under Node 26 `--permission`. |
| `chaospilot validate [config.json]` | Validates declarative v1 JSON shape and scenario contract (defaults to `chaospilot.json`); executes no extension code. |
| `chaospilot run [config.json] --approve-builtins` | Executes the validated scenario against built-in fixture extensions (`fixture-echo`, `fixture-note`, `fixture-text`) under Node 26 restricted permissions. |
| `chaospilot report <result.json> [json\|csv]` | Validates and exports a v1 structured record (or `{ record }` wrapper) to stdout. Defaults to JSON; rejects inconsistent verdicts. |
| `chaospilot --help` / `--version` | Prints usage text or package version (`0.3.0-experimental.1`). |

## Exit Codes

- **0** — Command succeeded (for `run`, verdict is `PASS`).
- **1** — Valid evaluation completed with non-`PASS` verdict (`FAIL`, `ERROR`, or `INCONCLUSIVE`).
- **2** — Invalid arguments/config, malformed JSON, JSON `null`/primitive, symlink target, URI scheme (`https:`, `file:`, `data:`, etc.), file `> 64 KiB`, inconsistent verdict on `report`, or `chaospilot.json` already exists on `init`.
- **3** — Missing prerequisites (`doctor`), missing file (`ENOENT`), or operational failure.
- **130** — Cancelled by `SIGINT` during `run`.

## Filesystem & Execution Boundaries

All config/report reads use `O_RDONLY | O_NONBLOCK | O_NOFOLLOW`, verify `stat.isFile()`, reject NUL bytes and URI schemes (`/^[a-zA-Z][a-zA-Z0-9+.-]*:/`), and enforce a `64 KiB` ceiling.

~~~sh
env -i "$(command -v node)" --permission \
  --allow-fs-read=./node_modules --allow-fs-read=./chaospilot.json \
  ./node_modules/chaospilot/src/framework/cli.js run --approve-builtins > result.json
./node_modules/.bin/chaospilot report result.json csv
~~~

See the CI/CD workflow example at [`examples/ci/chaospilot-fixture.yml`](../examples/ci/chaospilot-fixture.yml), plus [Quick Start](./QUICKSTART.md) and [Troubleshooting](./TROUBLESHOOTING.md).
