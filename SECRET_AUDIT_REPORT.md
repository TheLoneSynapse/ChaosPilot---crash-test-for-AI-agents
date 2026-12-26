# ChaosPilot credential exposure audit

**Scope:** Local checkout of `engineering/framework-phase-1`, its Git object store, and package outputs generated from the audited packaging configuration. **Result:** No project-owned live credential was confirmed. No rotation is indicated by the confirmed findings below. This is a point-in-time local audit, not proof of absence.

## Findings

| Affected path | Credential or sensitive-data category | Severity | Rotation needed |
| --- | --- | --- | --- |
| `node_modules/ssh2/test/fixtures/` | Upstream SSH and TLS private test keys, including encrypted test fixtures. Local dependency content; not tracked or present in either npm archive. | Informational | No. If any fixture key was independently reused as a real credential, rotate that deployment's key. |
| `test/security.test.js` | Synthetic authorization-header fixture, not a live token. | Informational | No |
| `test/paired-oracle.test.js` | Synthetic URL-credential fixture, not a live account. | Informational | No |
| `.freebuff/project-id` | Ignored local tool project identifier; no credential pattern detected. | Informational | No |

Broad matching also flagged credential-shaped example text, variable assignments, dependency parser fixtures and OCR text. These matches were not confirmed as live credentials. No live values were tested against providers or transmitted.

## Verification coverage

- **Working directory:** Gitleaks 8.24.3 ran with 100% redaction and two decoding levels; exit 0, no findings. A second pass enumerated 8,704 regular files before this report was written, including ignored dependencies, local tooling and environment metadata, Git control files, deployment configuration, benchmark evidence and editor settings. It searched for key blocks, authorization headers, credential assignments, embedded URL credentials and webhook URLs. Ten links were counted but not followed. No local environment credential file was found outside installed dependency material; the workspace scan did not read environment variable values.
- **Git:** Redacted Gitleaks history scan with `--all --reflog --full-history -m`: seven commits across seven local refs, including remote-tracking refs; no local tags; exit 0. The supplemental local-object sweep enumerated 258 blobs, seven commit objects and 32 trees, including 60 blobs reported unreachable without reflogs. It checked raw blob and commit contents and used redacted Gitleaks on text objects not mapped to a path in the scanned revisions. Refs and tree entries supplied historical paths. No Git fetch or history rewrite was performed.
- **Screenshots and archives:** Tesseract 5.5.6 OCR ran on 27 distinct raster payloads across the working directory and Git objects. OCR text was checked in memory, without including it in the report. The supplemental scan opened ZIP, gzip and tar payloads in memory, including two dependency ZIP fixtures, with a depth limit of four and a 32 MiB per-payload read limit. One dependency source file was initially misidentified by the tar signature heuristic; a direct Gitleaks stdin scan of that file returned exit 0.
- **Package verification:** Built and inspected actual tarballs for both root `npm pack` and the lightweight fixture pack script in a disposable checkout. Both contained 18 files and excluded synthetic probes named like credentials as well as an unlisted ordinary source file placed under each formerly recursive inclusion directory. Both unpacked tarballs passed redacted Gitleaks scans.
- **Controls and regressions:** A generated, nonfunctional token-shaped Gitleaks control returned the expected finding exit code (1). Standard suite: 41 tests, 39 passed, 2 skipped, 0 failed. `git diff --check` passed. No historical benchmark files were modified.

## Publication hardening

- [Git ignore rules](./.gitignore) now cover common environment overrides, local credential stores, private keys, and package archives. Keep the allowed environment templates credential-free. Ignore rules do not protect already tracked files or files deliberately force-added.
- [Package metadata](./package.json) and the [fixture pack script](./scripts/pack-fixture.mjs) use the same explicit file list. The script no longer copies directories recursively and rejects symlinked inputs. The private-package restriction and existing Docker build-context allowlist remain intact.

## Limits

This audit did not access hosted-only Git objects or GitHub artifacts, other checkouts, user-level credential stores outside the workspace, credential helpers, processes, containers or external services. OCR and pattern matching can miss small, obscured, encrypted or unusually formatted content; archives requiring passwords were not decrypted. An allowlist prevents incidental inclusion of neighboring files, not secrets embedded in an intentionally packaged file. No credentials were deleted, no history was rewritten, and nothing was staged, committed or pushed.
