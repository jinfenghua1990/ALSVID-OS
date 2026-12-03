#!/usr/bin/env bash
# Shared helper for CX23 owner-privileged database initialization and schema migrations.
# Expects caller to set: set -Eeuo pipefail

alsvid_load_owner_context() {
  local root="$1" config_file="$2"
  [[ -f "$config_file" ]] || { echo 'FAIL: environment file is missing' >&2; exit 1; }
  [[ "$(id -u)" == 0 ]] || { echo 'FAIL: run CX23 database commands as root to read protected secrets' >&2; exit 1; }
  for tool in docker python3; do
    command -v "$tool" >/dev/null || { echo "FAIL: $tool is required" >&2; exit 1; }
  done

  ALSVID_CX23_COMPOSE=(
    docker compose
    --project-directory "$root"
    --env-file "$config_file"
    -f "$root/infra/docker-compose.cx23.yml"
    -f "$root/infra/docker-compose.cx23-backup.yml"
  )

  local resolved
  resolved=$("${ALSVID_CX23_COMPOSE[@]}" --profile app --profile backup config --format json | python3 -c '
import json, sys
cfg = json.load(sys.stdin)
pg = cfg.get("services", {}).get("postgres", {}).get("environment", {})
secrets = cfg.get("secrets", {})
print(pg.get("POSTGRES_DB", ""))
print(pg.get("ALSVID_DATABASE_USER", ""))
print(secrets.get("owner_password", {}).get("file", ""))
')
  ALSVID_DB_NAME=$(printf '%s\n' "$resolved" | sed -n '1p')
  ALSVID_OWNER_USER=$(printf '%s\n' "$resolved" | sed -n '2p')
  local owner_password_file
  owner_password_file=$(printf '%s\n' "$resolved" | sed -n '3p')

  [[ -n "$ALSVID_DB_NAME" && "$ALSVID_OWNER_USER" == "alsvid_owner" && -f "$owner_password_file" ]] || {
    echo 'FAIL: CX23 database configuration or owner password file is invalid' >&2
    exit 1
  }

  local owner_password
  owner_password=$(< "$owner_password_file")
  if [[ "$owner_password" == *$'\n'* || "$owner_password" == *$'\r'* ]] || (( ${#owner_password} < 32 )) || [[ "${owner_password,,}" == *replace* ]]; then
    echo 'FAIL: owner password file is invalid' >&2
    exit 1
  fi

  local encoded_password
  encoded_password=$(ALSVID_RAW_PW="$owner_password" python3 -c 'import os, urllib.parse; print(urllib.parse.quote(os.environ["ALSVID_RAW_PW"], safe=""))')
  export PGPASSWORD="$owner_password"
  export PGCONNECT_TIMEOUT=15
  export ALSVID_DATABASE_TARGET=cx23
  export ALSVID_DATABASE_HOST=postgres
  export ALSVID_DATABASE_NAME="$ALSVID_DB_NAME"
  export ALSVID_DATABASE_USER="$ALSVID_OWNER_USER"
  export DATABASE_URL="postgresql://${ALSVID_OWNER_USER}:${encoded_password}@postgres:5432/${ALSVID_DB_NAME}"
  export DIRECT_DATABASE_URL="$DATABASE_URL"
  unset owner_password encoded_password

  local pg_id pg_health
  pg_id=$("${ALSVID_CX23_COMPOSE[@]}" ps -q postgres || true)
  if [[ -z "$pg_id" ]]; then
    "${ALSVID_CX23_COMPOSE[@]}" up -d --wait postgres >/dev/null
    pg_id=$("${ALSVID_CX23_COMPOSE[@]}" ps -q postgres)
  fi
  pg_health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}running{{end}}' "$pg_id")
  [[ "$pg_health" == "healthy" || "$pg_health" == "running" ]] || {
    echo "FAIL: postgres container is not ready (status: $pg_health)" >&2
    exit 1
  }
}

alsvid_owner_psql() {
  "${ALSVID_CX23_COMPOSE[@]}" --profile backup run --rm --no-deps -T \
    --entrypoint psql \
    -e PGPASSWORD -e PGCONNECT_TIMEOUT \
    backup \
    -h postgres -U "$ALSVID_OWNER_USER" -d "$ALSVID_DB_NAME" -w "$@"
}

alsvid_apply_and_verify_roles() {
  alsvid_owner_psql -X -v ON_ERROR_STOP=1 \
    --set=database_name="$ALSVID_DB_NAME" \
    --set=app_user=alsvid_app \
    --set=backup_user=alsvid_backup \
    --set=owner_user="$ALSVID_OWNER_USER" \
    -f /usr/local/share/alsvid/grant-restored-roles.sql

  local verified
  verified=$(alsvid_owner_psql -X -qAt -v ON_ERROR_STOP=1 \
    --set=database_name="$ALSVID_DB_NAME" \
    --set=app_user=alsvid_app \
    --set=backup_user=alsvid_backup \
    --set=owner_user="$ALSVID_OWNER_USER" \
    -f /usr/local/share/alsvid/verify-restored-roles.sql)
  [[ "$verified" == "t" ]] || {
    echo 'FAIL: CX23 role ownership/privilege verification failed' >&2
    exit 1
  }
}
