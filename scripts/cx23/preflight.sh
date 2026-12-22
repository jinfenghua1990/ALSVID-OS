#!/usr/bin/env bash
# Read-only deployment configuration checks for CX23. Does not connect or deploy.
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
config_file=${1:?Usage: preflight.sh /path/to/cx23.env}
[[ -f "$config_file" ]] || { echo 'FAIL: environment file is missing' >&2; exit 1; }
[[ "$(id -u)" == 0 ]] || { echo 'FAIL: run the preflight as root to inspect and use protected host files' >&2; exit 1; }
command -v docker >/dev/null || { echo 'FAIL: Docker CLI is required' >&2; exit 1; }
compose_version=$(docker compose version --short 2>/dev/null) || { echo 'FAIL: Docker Compose plugin is required' >&2; exit 1; }
compose_version=${compose_version#v}
if [[ ! "$compose_version" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+) ]]; then
  echo 'FAIL: Docker Compose version could not be parsed' >&2
  exit 1
fi
compose_major=${BASH_REMATCH[1]}
compose_minor=${BASH_REMATCH[2]}
if (( compose_major < 2 || (compose_major == 2 && compose_minor < 30) )); then
  echo 'FAIL: Docker Compose 2.30.0 or later is required' >&2
  exit 1
fi

compose=(docker compose --project-directory "$root" --env-file "$config_file" -f "$root/infra/docker-compose.cx23.yml" -f "$root/infra/docker-compose.cx23-backup.yml")
if ! config=$("${compose[@]}" --profile app --profile export --profile backup --profile restore config --format json 2>/dev/null); then
  echo 'FAIL: Compose configuration is invalid or required values are missing' >&2
  exit 1
fi

if ! printf '%s' "$config" | node "$root/scripts/cx23/preflight-config.js"; then
  exit 1
fi
printf 'CX23 preflight passed. This checks configuration only; it does not verify credentials, image availability, host state, or service health.\n'
