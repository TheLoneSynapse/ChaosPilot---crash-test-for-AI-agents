# Contributing to ChaosPilot

ChaosPilot is an experimental local AI agent security harness licensed under [Apache-2.0](./LICENSE). Contributions are welcome as long as they preserve the project's security boundaries, honesty standards, and deterministic verification discipline.

## Development Setup

~~~sh
npm ci --ignore-scripts
npm audit --omit=dev
npm test
~~~

Use **Node.js 26** when developing or testing `src/framework/`, SDK consumers, or CLI executable flows. Use **rootless Docker** (never a rootful production daemon) for optional container regression tests.

## Required Checks Before Opening a PR

~~~sh
node --check src/*.js src/framework/*.js test/*.js benchmark/*.js images/service.mjs
npm audit --omit=dev
npm test
git diff --check
~~~

If you touch Docker isolation or worker logic, also run the rootless regression suite with your pinned local images:

~~~sh
CHAOSPILOT_DOCKER_TEST=true node test/docker-runtime.test.js
~~~

If you touch `public/index.html` or `src/api.js`, run the headless Chrome regression suite:

~~~sh
CHAOSPILOT_BROWSER_TEST=true node test/browser-ui.test.js
~~~

## Standards & Boundaries

- **Do not weaken security controls** (bearer-token auth, separate worker token, rootless Docker enforcement, `O_NOFOLLOW`, approval validation, frozen records, CSP headers).
- **Do not introduce untrusted remote plugin loading** or arbitrary provider URLs/keys in the UI or declarative configs.
- **Keep evidence honest:** never invent benchmark numbers, never pool offline replay / deterministic stub / live-model denominators, and never document proposed features as implemented.
- **Preserve third-party attribution:** review [docs/THIRD_PARTY_ATTRIBUTION.md](./docs/THIRD_PARTY_ATTRIBUTION.md) when touching dependencies.
- **Report security vulnerabilities privately:** see [SECURITY.md](./SECURITY.md). Do not commit `.env` files, tokens, raw traces, or credentials.

## Documentation Layout

Keep the repository root minimal (`README.md`, `LICENSE`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`, package metadata). Place guides, references, and reports under `docs/` and keep all relative Markdown links valid.
