#!/usr/bin/env bash
# Recover unhealthy stateless services; report database health failures without restarting PostgreSQL.
set -Eeuo pipefail
root=${ALSVID_ROOT:-/opt/alsvid}
config=${ALSVID_COMPOSE_ENV_FILE:-/opt/alsvid/config/cx23.env}
cd "$root"
compose=(docker compose --env-file "$config" -f "$root/infra/docker-compose.cx23.yml" -f "$root/infra/docker-compose.cx23-backup.yml" --profile app)

for service in admin storefront gateway postgres; do
  id=$("${compose[@]}" ps -q "$service")
  [[ -n "$id" ]] || continue
  state=$(docker inspect --format '{{.State.Status}}' "$id")
  [[ "$state" == running ]] || continue
  health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id")
  [[ "$health" == unhealthy ]] || continue
  if [[ "$service" == postgres ]]; then
    printf 'CRITICAL: PostgreSQL is unhealthy; left it running for diagnosis.\n' >&2
    continue
  fi
  printf 'WARNING: restarting unhealthy stateless service %s.\n' "$service" >&2
  "${compose[@]}" restart --no-deps "$service"
done
