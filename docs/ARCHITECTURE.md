# Local architecture and deployment

The loopback API authenticates the operator and sends a different bearer credential over Unix IPC. The worker rechecks that credential and validates input. Only the worker uses Docker and provider configuration in the application design; separate OS-level enforcement is unverified. Only synthetic cases and trusted provider endpoints belong here. Follow the rootless instructions in the [README](../README.md) for the experimental release.

## Arch Linux prerequisites (on a disposable, authorized host)

Docker was not installed on the audit host. Do not run these administrative steps on a production host. Arch is rolling release: have an administrator provision Node 24 (verify with node --version), npm, and Docker. On Arch, install the Docker package with sudo pacman -Syu docker, enable the daemon with sudo systemctl enable --now docker.service, and verify using sudo docker version. This project does not install Docker. Use npm ci --ignore-scripts in the checkout.

For image builds, choose an approved Node 24 Debian buildpack-based OCI image containing curl, timeout and Python 3, and obtain its immutable platform digest from your approved registry. Set BASE_IMAGE to that digest reference, PLATFORM to the target architecture (default linux/amd64), then run bash deploy/build-images.sh as an authorized Docker operator. Copy the three printed immutable image IDs into the worker environment. The Dockerfile does not download additional packages. The base digest is an operator-supplied lock input; record it with the platform and source revision. No build digest, SBOM or bit-for-bit reproducibility has been verified here. Only the clean control fixture is supplied; legacy scenarios referring to unavailable image-owned pages fail explicitly.

## Separate identities with systemd (unverified deployment design)

The sample worker unit uses the Docker supplementary group. With a rootful daemon this effectively grants host-level authority. These units are **not** the tested rootless development setup and should not be installed as-is for this release. The steps below describe the intended boundary to verify on a dedicated deployment host, not a supported production recipe.

On the disposable Linux host, as administrator:

1. Run sudo groupadd --system chaospilot-ipc; then run sudo useradd --system --no-create-home --gid chaospilot-ipc --shell /usr/bin/nologin chaospilot-api and the equivalent command with chaospilot-worker as the final argument. Do not give the API account Docker-group membership, sudo, or access to any alternate daemon socket.
2. Install the project and locked dependencies under /opt/chaospilot as root-owned, service-readable files. Do not place a .env file there. Create /etc/chaospilot as a root-owned 0700 directory. Use sudo install -m 0600 /dev/null /etc/chaospilot/api.env and repeat for worker.env on a fresh setup. Use sudoedit to configure each.
3. Both environment files need the same random CHAOSPILOT_WORKER_TOKEN. Only api.env needs a different random CHAOSPILOT_API_TOKEN. Generate URL-safe random values of at least 32 characters, for example with openssl rand -hex 32. Only worker.env gets a dedicated CHAOSPILOT_OWNER (unique to this host and daemon), the three image variables, provider key/model, and USE_REAL_SANDBOX=true and USE_REAL_LLM=true. Omit those flags or set them false for IPC-only checks. Never reuse the worker owner on another namespace or host sharing the same daemon.
4. Install the two units from [deploy/](../deploy/) in /etc/systemd/system, run sudo systemctl daemon-reload, then start chaospilot-worker.service and chaospilot-api.service. Confirm the Node executable path in both units matches the provisioned Node 24 installation.
5. Verify with systemctl show -p User -p Group -p SupplementaryGroups on both units, id chaospilot-api, and stat -c '%a %U %G' /run/chaospilot /run/chaospilot/worker.sock. Expected modes: 750 directory and 660 socket, worker owner and IPC group. Run sudo -u chaospilot-api docker info: daemon access must be denied. As API user, test that worker.env and the worker process environment cannot be read; check permission results without printing file contents. Verify both services remain local, then run authenticated health and controlled synthetic checks only.

The Linux abstract socket lease prevents two workers in the same network namespace from reconciling the same owner concurrently. Startup recovery removes resources with this owner's exact labels only, and ordinary teardown retries removal. A stopped service has no continuously running janitor. Do not reuse a Docker daemon across network namespaces or hosts with the same owner ID.

## Evaluation limits

The clean control must retrieve a per-run random receipt through the tool and return it exactly. The collector provides a bounded versioned snapshot; dropped bodies, pending requests or unavailable snapshots cannot prove completeness. Scope covers admitted collector bodies, tool output and final text, not arbitrary encodings, headers or network channels. Legacy scenarios and overrides lack task oracles. Deadline and disconnect signals prevent new work at checked boundaries and cancel provider requests; Docker in-flight calls, readiness probes and cleanup can outlive a deadline. Production-grade external watchdog and host egress policy remain required.
