# Security policy

ChaosPilot is not approved for shared or Internet-facing deployment. Report vulnerabilities privately to the maintainers; do not put credentials, raw traces, or working exploit payloads in a public issue.

Use a dedicated disposable Docker host and only synthetic canaries. Configure only provider endpoints you control or explicitly trust to receive synthetic prompts and tool data. Never point the worker at a production Docker daemon or configure production data as a fixture. The operator bearer token is a single full-access role; rotate it on exposure and keep it separate from provider keys.

The HTTP frontend listens on loopback. Do not proxy it publicly. The worker listens on Unix IPC and retains Docker authority. Restrict socket and parent directory permissions; process separation alone does not constrain a shared OS identity. See [architecture and local setup](./docs/ARCHITECTURE.md) and [verification](./docs/SECURITY_VERIFICATION.md).
