# Third-party attribution and release licensing

ChaosPilot is licensed under the **Apache License, Version 2.0** ([LICENSE](../LICENSE)), as approved by the repository owner. Copyright and contribution rights remain with their respective holders. The Apache-2.0 license provides permissive use, explicit patent terms, and compatibility with the Apache-licensed direct dependencies below.

| Locked direct dependency | License in lockfile | Upstream |
|---|---|---|
| Dockerode 5.0.1 | Apache-2.0 | [apocas/dockerode](https://github.com/apocas/dockerode) |
| dotenv 18.0.9 | BSD-2-Clause | [motdotla/dotenv](https://github.com/motdotla/dotenv) |
| Fastify 5.12.8 | MIT | [fastify/fastify](https://github.com/fastify/fastify) |
| OpenAI SDK 7.53.0 | Apache-2.0 | [openai/openai-node](https://github.com/openai/openai-node) |

The npm lock also includes transitive MIT, BSD, ISC, Apache-2.0 and Unlicense declarations. Three entries have no license field in the lockfile: buildcheck, cpu-features and ssh2. The installed packages each carry a Brian White MIT-style LICENSE; verify those files and complete the full transitive notice inventory against the exact distribution before publishing bundled dependencies. Preserve applicable license and copyright notices, Apache NOTICE files where supplied, and any other required terms. The proposed **source-only** inventory excludes installed dependencies, container layers, browser binaries and model weights.

The sandbox images extend the [official Node Bookworm image](https://hub.docker.com/_/node); Node, Debian and their dependencies carry separate terms. If distributing built images, review their complete component licenses, notices and any corresponding-source obligations for copyleft content. Docker, Chrome, Ollama and Qwen were external verification tools/artifacts; none is included or endorsed by this repository. The study references [AgentDojo](https://arxiv.org/abs/2406.13352v3) for evaluation context, without claiming equivalent benchmarks.
