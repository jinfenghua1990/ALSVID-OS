#!/usr/bin/env bash
# Restore a verified PostgreSQL custom archive streamed from the operator Mac.
# The age private identity and plaintext archive never reside on CX23.
set -Eeuo pipefail
: "${DATABASE_URL:?Set the CX23 owner database URL}"
: "${ALSVID_DATABASE_TARGET:?Set the target kind}"
: "${ALSVID_DATABASE_HOST:?Set the expected internal database host}"
: "${ALSVID_DATABASE_NAME:?Set the expected target database name}"
: "${ALSVID_DATABASE_USER:?Set the expected database owner}"
: "${ALSVID_APP_USER:?Set the runtime database role}"
: "${ALSVID_BACKUP_USER:?Set the backup database role}"
[[ "$ALSVID_DATABASE_TARGET" == cx23 && "$ALSVID_DATABASE_HOST" == postgres ]] || { echo 'Restore target must be the internal CX23 PostgreSQL service' >&2; exit 1; }
[[ "${ALSVID_ALLOW_CX23_RESTORE:-}" == YES ]] || { echo 'Set ALSVID_ALLOW_CX23_RESTORE=YES only for the authorized restore window' >&2; exit 1; }
restore_grants_only=${ALSVID_RESTORE_GRANTS_ONLY:-no}
[[ "$restore_grants_only" == no || "$restore_grants_only" == YES ]] || { echo 'ALSVID_RESTORE_GRANTS_ONLY must be no or YES' >&2; exit 1; }
for tool in pg_restore psql python3; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }; done
restore_version=$(pg_restore --version)
[[ "$restore_version" =~ ^pg_restore\ \(PostgreSQL\)\ 18([.[:space:]]|$) ]] || { echo 'PostgreSQL 18 pg_restore is required' >&2; exit 1; }
grant_file=/usr/local/share/alsvid/grant-restored-roles.sql
[[ -r "$grant_file" ]] || { echo 'Restored-role grant SQL is missing from the backup image' >&2; exit 1; }
verify_file=/usr/local/share/alsvid/verify-restored-roles.sql
[[ -r "$verify_file" ]] || { echo 'Restored-role verification SQL is missing from the backup image' >&2; exit 1; }

verify_restored_roles() {
  local result
  result=$(psql --dbname=service=alsvid_cx23_restore -X -qAt -v ON_ERROR_STOP=1 \
    --set=database_name="$ALSVID_DATABASE_NAME" --set=app_user="$ALSVID_APP_USER" \
    --set=backup_user="$ALSVID_BACKUP_USER" --set=owner_user="$ALSVID_DATABASE_USER" \
    --file="$verify_file")
  [[ "$result" == t ]] || { echo 'Restored database ownership or runtime/backup permissions failed verification' >&2; exit 1; }
}

umask 077
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT
DATABASE_URL="$DATABASE_URL" ALSVID_DATABASE_HOST="$ALSVID_DATABASE_HOST" ALSVID_DATABASE_NAME="$ALSVID_DATABASE_NAME" ALSVID_DATABASE_USER="$ALSVID_DATABASE_USER" ALSVID_RESTORE_SERVICE_FILE="$tmp_dir/pg_service.conf" python3 - <<'PY'
import os
import sys
from urllib.parse import unquote, urlsplit

try:
    url = urlsplit(os.environ['DATABASE_URL'])
    values = {'host': url.hostname or '', 'port': str(url.port or 5432),
              'dbname': unquote(url.path.lstrip('/')), 'user': unquote(url.username or ''),
              'password': unquote(url.password or ''), 'sslmode': 'disable'}
    valid = (url.scheme in ('postgres', 'postgresql')
             and values['host'] == os.environ['ALSVID_DATABASE_HOST']
             and values['dbname'] == os.environ['ALSVID_DATABASE_NAME']
             and values['user'] == os.environ['ALSVID_DATABASE_USER']
             and not url.query and not url.fragment and bool(values['password'])
             and all('\n' not in value and '\r' not in value for value in values.values()))
except (ValueError, UnicodeError):
    valid = False
if not valid:
    print('Restore URL must match the exact internal CX23 host, database, and owner', file=sys.stderr)
    sys.exit(1)
if any(ord(char) < 32 or ord(char) == 127 for value in values.values() for char in value):
    raise SystemExit('Restore URL contains an unsupported control character')
def quote(value):
    return "'" + value.replace('\\', '\\\\').replace("'", "\\'") + "'"
with open(os.environ['ALSVID_RESTORE_SERVICE_FILE'], 'w', encoding='utf-8') as output:
    output.write('[alsvid_cx23_restore]\n')
    for key, value in values.items(): output.write(f'{key}={quote(value)}\n')
PY

export PGSERVICEFILE="$tmp_dir/pg_service.conf" PGCONNECT_TIMEOUT=15
if [[ "$restore_grants_only" == YES ]]; then
  custom_schemas=$(psql --dbname=service=alsvid_cx23_restore -X -A -t -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_namespace WHERE nspname NOT IN ('pg_catalog','information_schema','public') AND nspname NOT LIKE 'pg_toast%' AND nspname NOT LIKE 'pg_temp_%'")
  [[ "$custom_schemas" =~ ^[1-9][0-9]*$ ]] || { echo 'Grant-only mode requires a restored database with custom schemas' >&2; exit 1; }
  psql --dbname=service=alsvid_cx23_restore -X -v ON_ERROR_STOP=1 \
    --set=database_name="$ALSVID_DATABASE_NAME" --set=app_user="$ALSVID_APP_USER" \
    --set=backup_user="$ALSVID_BACKUP_USER" --set=owner_user="$ALSVID_DATABASE_USER" \
    --file="$grant_file"
  verify_restored_roles
  printf 'Restored-role grants applied to the existing CX23 database.\n'
  exit 0
fi
[[ ! -t 0 ]] || { echo 'Restore archive must be streamed through stdin from the operator workstation' >&2; exit 1; }
occupied=$(psql --dbname=service=alsvid_cx23_restore -X -A -t -v ON_ERROR_STOP=1 -c "SELECT (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%') + (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%') + (SELECT count(*) FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%') + (SELECT count(*) FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%') + (SELECT count(*) FROM pg_largeobject_metadata)")
schemas=$(psql --dbname=service=alsvid_cx23_restore -X -A -t -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_namespace WHERE nspname NOT IN ('pg_catalog','information_schema','public') AND nspname NOT LIKE 'pg_toast%' AND nspname NOT LIKE 'pg_temp_%'")
[[ "$occupied" == 0 && "$schemas" == 0 ]] || { echo 'CX23 target database is not empty; restore refused without dropping any object' >&2; exit 1; }

pg_restore --dbname=service=alsvid_cx23_restore --exit-on-error --single-transaction --no-owner --no-privileges -
psql --dbname=service=alsvid_cx23_restore -X -v ON_ERROR_STOP=1 \
  --set=database_name="$ALSVID_DATABASE_NAME" --set=app_user="$ALSVID_APP_USER" \
  --set=backup_user="$ALSVID_BACKUP_USER" --set=owner_user="$ALSVID_DATABASE_USER" \
  --file="$grant_file"
verify_restored_roles

printf 'Verified custom archive restored from stdin into the empty CX23 database; runtime and backup grants applied. Verify migration records, row counts, sequence values, R2 references, permissions, and application behavior before cutover.\n'
