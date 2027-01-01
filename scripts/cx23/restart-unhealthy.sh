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
  if [[ "$state" != running ]]; then
    # 部署回滚/健康等待失败可能把无状态服务留在停止状态，只重启 unhealthy
    # 救不回来（官网整站 502）。数据库仍只报告不自动动。
    if [[ "$service" == postgres ]]; then
      printf 'CRITICAL: PostgreSQL is %s; left it for diagnosis.\n' "$state" >&2
    else
      printf 'WARNING: starting stopped stateless service %s (was %s).\n' "$service" "$state" >&2
      "${compose[@]}" up -d --no-deps "$service" || true
    fi
    continue
  fi
  health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id")
  [[ "$health" == unhealthy ]] || continue
  if [[ "$service" == postgres ]]; then
    printf 'CRITICAL: PostgreSQL is unhealthy; left it running for diagnosis.\n' >&2
    continue
  fi
  printf 'WARNING: restarting unhealthy stateless service %s.\n' "$service" >&2
  "${compose[@]}" restart --no-deps "$service"
done
