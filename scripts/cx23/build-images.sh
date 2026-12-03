#!/usr/bin/env bash
# Build images locally for CX23; no registry push or deployment.
set -euo pipefail
: "${ALSVID_IMAGE_TAG:?Set a unique reviewable image tag}"
case "$ALSVID_IMAGE_TAG" in *[!a-zA-Z0-9_.-]*|'') echo 'Invalid image tag' >&2; exit 1;; esac
command -v docker >/dev/null || { echo 'Docker CLI is required' >&2; exit 1; }
docker buildx version >/dev/null
root=$(cd "$(dirname "$0")/../.." && pwd)
# --load keeps the results local; registry push is a separate action.
docker buildx build --platform linux/amd64 --load -f "$root/infra/docker/Dockerfile.v2-api" -t "alsvid-admin:$ALSVID_IMAGE_TAG" "$root"
docker buildx build --platform linux/amd64 --load -f "$root/infra/docker/Dockerfile.v2-storefront" -t "alsvid-storefront:$ALSVID_IMAGE_TAG" "$root"
docker buildx build --platform linux/amd64 --load -f "$root/infra/docker/Dockerfile.cx23-backup" -t "alsvid-backup:$ALSVID_IMAGE_TAG" "$root"
printf 'Built local AMD64 images. Inspect, test and publish immutable digests before deployment.\n'
