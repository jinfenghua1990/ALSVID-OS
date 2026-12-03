#!/usr/bin/env bash
# Apply pending schema migrations as alsvid_owner on an initialized CX23 PostgreSQL database.
set -Eeuo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
config_file=${1:?Usage: migrate-db.sh /path/to/cx23.env}
[[ "${ALSVID_ALLOW_DB_MIGRATION:-}" == "YES" ]] || {
  echo 'Set ALSVID_ALLOW_DB_MIGRATION=YES only during an authorized CX23 schema migration.' >&2
  exit 1
}

# shellcheck source=scripts/cx23/_db-owner-env.sh
source "$root/scripts/cx23/_db-owner-env.sh"
alsvid_load_owner_context "$root" "$config_file"

products_ready=$(alsvid_owner_psql -X -qAt -v ON_ERROR_STOP=1 -c "SELECT to_regclass('alsvid_v2.products') IS NOT NULL")
if [[ "$products_ready" != "t" ]]; then
  echo 'FAIL: alsvid_v2.products does not exist; run init-fresh-db.sh for a brand-new database first.' >&2
  exit 1
fi

"${ALSVID_CX23_COMPOSE[@]}" --profile app run --rm --no-deps -T \
  --entrypoint node \
  -e DIRECT_DATABASE_URL -e ALSVID_DATABASE_TARGET -e ALSVID_DATABASE_HOST -e ALSVID_DATABASE_NAME -e ALSVID_DATABASE_USER \
  admin migrate.js

alsvid_apply_and_verify_roles
printf 'CX23 schema migrations applied and role privileges verified.\n'
