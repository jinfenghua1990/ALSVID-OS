#!/usr/bin/env bash
# Remove only dangling images older than seven days; never prune tagged rollback images.
set -Eeuo pipefail
command -v docker >/dev/null || { echo 'Docker CLI is required' >&2; exit 1; }
docker image prune --force --filter 'until=168h'
