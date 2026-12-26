#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${BASE_IMAGE:?Set BASE_IMAGE to an approved Node 24 Debian image digest}"
if [[ ! "$BASE_IMAGE" =~ ^[^[:space:]@]+@sha256:[a-f0-9]{64}$ ]]; then
  printf '%s\n' 'BASE_IMAGE must be a registry digest reference.' >&2
  exit 2
fi
: "${PLATFORM:=linux/amd64}"
for target in sandbox docs collector; do
  docker build --platform "$PLATFORM" --build-arg "BASE_IMAGE=$BASE_IMAGE" \
    --target "$target" --tag "chaospilot-$target:local" --file images/Dockerfile .
  printf '%s_IMAGE=%s\n' "${target^^}" "$(docker image inspect --format '{{.Id}}' "chaospilot-$target:local")"
done
