# ChaosPilot fixture SDK and CLI

Private, Apache-2.0 local experimental package. The source-only tarball has no runtime dependencies. Node 24 and 26 support declarative validation and serialization; executable fixtures require Node 26 with restricted permissions and an empty environment.

- SDK: see [SDK_REFERENCE.md](./docs/SDK_REFERENCE.md).
- CLI: see [CLI_REFERENCE.md](./docs/CLI_REFERENCE.md).
- Extension review and permissions: see [PLUGIN_CONTRACTS.md](./docs/PLUGIN_CONTRACTS.md).
- See [LICENSE](./LICENSE) and [attribution](./docs/THIRD_PARTY_ATTRIBUTION.md).

This package does not include the dashboard, Docker worker, benchmark results, or an inference provider. It runs reviewed synthetic fixtures only. It is not a production service, a security sandbox, or evidence attestation.
