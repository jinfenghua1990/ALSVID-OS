#!/usr/bin/env bash
# Emit a data-free comparison manifest from the authorized source or target.
set -Eeuo pipefail
: "${DATABASE_URL:?Set the database URL for the selected manifest target}"
: "${ALSVID_MANIFEST_KIND:?Set ALSVID_MANIFEST_KIND to source or target}"
[[ "$ALSVID_MANIFEST_KIND" == source || "$ALSVID_MANIFEST_KIND" == target ]] || { echo 'ALSVID_MANIFEST_KIND must be source or target' >&2; exit 1; }
for tool in psql python3; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }; done
psql_version=$(psql --version)
[[ "$psql_version" =~ ^psql\ \(PostgreSQL\)\ 18([.[:space:]]|$) ]] || { echo 'PostgreSQL 18 psql is required' >&2; exit 1; }

if [[ "$ALSVID_MANIFEST_KIND" == source ]]; then
  [[ "${ALSVID_ALLOW_PRODUCTION_READ:-}" == YES ]] || { echo 'Set ALSVID_ALLOW_PRODUCTION_READ=YES only after authorizing a source read' >&2; exit 1; }
  # This is an operator attestation; this script cannot inspect GCP writers or prevent new source connections.
  [[ "${ALSVID_SOURCE_WRITES_FROZEN:-}" == YES ]] || { echo 'Set ALSVID_SOURCE_WRITES_FROZEN=YES only after all source writes are stopped' >&2; exit 1; }
  [[ -n "${PGSSLROOTCERT:-}" && -f "$PGSSLROOTCERT" ]] || { echo 'Source manifest requires a trusted Neon CA bundle' >&2; exit 1; }
else
  # This is an operator attestation; this script cannot prove that every target writer is stopped.
  [[ "${ALSVID_TARGET_WRITES_FROZEN:-}" == YES ]] || { echo 'Set ALSVID_TARGET_WRITES_FROZEN=YES only after all target writes are stopped' >&2; exit 1; }
fi

umask 077
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT
DATABASE_URL="$DATABASE_URL" ALSVID_MANIFEST_KIND="$ALSVID_MANIFEST_KIND" PGSSLROOTCERT="${PGSSLROOTCERT:-}" ALSVID_BACKUP_DB_HOST="${ALSVID_BACKUP_DB_HOST:-}" ALSVID_BACKUP_DB_NAME="${ALSVID_BACKUP_DB_NAME:-}" ALSVID_MANIFEST_SERVICE_FILE="$tmp_dir/pg_service.conf" python3 - <<'PY'
import os
import sys
from urllib.parse import unquote, urlsplit

expected_source_host = 'ep-shy-truth-b9laycln.c-7.eu-central-1.aws.neon.tech'
try:
    url = urlsplit(os.environ['DATABASE_URL'])
    values = {
        'host': url.hostname or '',
        'port': str(url.port or 5432),
        'dbname': unquote(url.path.lstrip('/')),
        'user': unquote(url.username or ''),
        'password': unquote(url.password or ''),
    }
    kind = os.environ['ALSVID_MANIFEST_KIND']
    if kind == 'source':
        valid = (values['host'] == expected_source_host
                 and values['dbname'] == 'ALSVID Production'
                 and '-pooler.' not in values['host'])
        values.update(sslmode='verify-full', sslrootcert=os.environ['PGSSLROOTCERT'])
    else:
        valid = (values['host'] == os.environ['ALSVID_BACKUP_DB_HOST'] == 'postgres'
                 and values['dbname'] == os.environ['ALSVID_BACKUP_DB_NAME']
                 and values['user'] == 'alsvid_backup')
        values['sslmode'] = 'disable'
    valid = (valid and url.scheme in ('postgres', 'postgresql')
             and bool(values['user'] and values['password'])
             and not url.query and not url.fragment
             and all('\n' not in value and '\r' not in value for value in values.values()))
except (ValueError, UnicodeError):
    valid = False
if not valid:
    print('Database URL does not match the explicitly selected source/target and read-only role', file=sys.stderr)
    sys.exit(1)
if any(ord(char) < 32 or ord(char) == 127 for value in values.values() for char in value):
    raise SystemExit('Database URL contains an unsupported control character')
def quote(value):
    return "'" + value.replace('\\', '\\\\').replace("'", "\\'") + "'"
with open(os.environ['ALSVID_MANIFEST_SERVICE_FILE'], 'w', encoding='utf-8') as output:
    output.write('[alsvid_manifest]\n')
    for key, value in values.items():
        output.write(f'{key}={quote(value)}\n')
PY

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
manifest_sql=/usr/local/share/alsvid/snapshot-manifest.sql
if [[ ! -r "$manifest_sql" ]]; then
  manifest_sql="$script_dir/../../infra/postgres/snapshot-manifest.sql"
fi
[[ -r "$manifest_sql" ]] || { echo 'Snapshot manifest SQL is missing' >&2; exit 1; }
PGSERVICEFILE="$tmp_dir/pg_service.conf" PGCONNECT_TIMEOUT=15 \
  psql --dbname=service=alsvid_manifest -X -qAt -v ON_ERROR_STOP=1 --file="$manifest_sql" \
  | { printf '{"kind":"manifest","side":"%s"}\n' "$ALSVID_MANIFEST_KIND"; cat; }
