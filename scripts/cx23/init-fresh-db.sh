#!/usr/bin/env bash
# Initialize a brand-new CX23 PostgreSQL 18 database (schema + all migrations + baseline dictionaries + role grants).
# Refuses to run if alsvid_v2 already exists; use migrate-db.sh for incremental updates.
set -Eeuo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
config_file=${1:?Usage: init-fresh-db.sh /path/to/cx23.env}
[[ "${ALSVID_ALLOW_FRESH_DB_INIT:-}" == "YES" ]] || {
  echo 'Set ALSVID_ALLOW_FRESH_DB_INIT=YES only when initializing a brand-new empty CX23 database.' >&2
  exit 1
}

# shellcheck source=scripts/cx23/_db-owner-env.sh
source "$root/scripts/cx23/_db-owner-env.sh"
alsvid_load_owner_context "$root" "$config_file"

existing_schema=$(alsvid_owner_psql -X -qAt -v ON_ERROR_STOP=1 -c "SELECT to_regnamespace('alsvid_v2') IS NOT NULL")
if [[ "$existing_schema" == "t" ]]; then
  echo 'FAIL: schema alsvid_v2 already exists; refusing fresh init (use migrate-db.sh for incremental migrations).' >&2
  exit 1
fi

"${ALSVID_CX23_COMPOSE[@]}" --profile app run --rm --no-deps -T \
  --entrypoint node \
  -e DATABASE_URL -e ALSVID_DATABASE_TARGET -e ALSVID_DATABASE_HOST -e ALSVID_DATABASE_NAME -e ALSVID_DATABASE_USER \
  admin init-postgres.js

"${ALSVID_CX23_COMPOSE[@]}" --profile app run --rm --no-deps -T \
  --entrypoint node \
  -e DIRECT_DATABASE_URL -e ALSVID_DATABASE_TARGET -e ALSVID_DATABASE_HOST -e ALSVID_DATABASE_NAME -e ALSVID_DATABASE_USER \
  admin migrate.js

alsvid_apply_and_verify_roles
printf 'Fresh CX23 PostgreSQL database initialized, migrated, seeded, and role-verified.\n'
