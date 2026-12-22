#!/usr/bin/env bash
# Restore only to a verified empty isolated Neon database; never to production.
set -euo pipefail
: "${TEST_DATABASE_URL:?An isolated Neon database URL is required}"
: "${ALSVID_RESTORE_DB_HOST:?Set the exact isolated endpoint host}"
: "${ALSVID_RESTORE_DB_NAME:?Set the exact isolated database name}"
: "${ALSVID_BACKUP_OBJECT:?Set the encrypted backup object path}"
: "${ALSVID_AGE_IDENTITY_FILE:?Set the age private identity file path}"
[[ "${ALSVID_ALLOW_ISOLATED_RESTORE:-}" == yes ]] || { echo 'Set ALSVID_ALLOW_ISOLATED_RESTORE=yes for the verified isolated target' >&2; exit 1; }
[[ "$ALSVID_BACKUP_OBJECT" == *.dump.age ]] && [[ -f "$ALSVID_AGE_IDENTITY_FILE" ]] || { echo 'Backup object or identity file invalid' >&2; exit 1; }
for tool in pg_restore psql age rclone sha256sum python3; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }; done
if [[ -n "${RCLONE_CONFIG:-}" && ! -f "$RCLONE_CONFIG" ]]; then
  echo 'Configured local rclone file was not found' >&2
  exit 1
fi
python3 - "$ALSVID_AGE_IDENTITY_FILE" "${RCLONE_CONFIG:-}" <<'PY'
import os, sys
for label, path in [('Age private identity', sys.argv[1]), ('rclone config', sys.argv[2])]:
    if not path:
        continue
    mode = os.stat(path).st_mode & 0o777
    if mode & 0o077:
        raise SystemExit(f'{label} must not be readable or writable by group/others')
PY
restore_version=$(pg_restore --version)
[[ "$restore_version" =~ ^pg_restore\ \(PostgreSQL\)\ 18([.[:space:]]|$) ]] || { echo 'PostgreSQL 18 pg_restore is required' >&2; exit 1; }
umask 077
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT
TEST_DATABASE_URL="$TEST_DATABASE_URL" ALSVID_RESTORE_DB_HOST="$ALSVID_RESTORE_DB_HOST" ALSVID_RESTORE_DB_NAME="$ALSVID_RESTORE_DB_NAME" ALSVID_RESTORE_SERVICE_FILE="$tmp_dir/pg_service.conf" python3 - <<'PY'
import os
from urllib.parse import urlsplit, unquote
try:
    url = urlsplit(os.environ['TEST_DATABASE_URL'])
    host = url.hostname or ''
    name = unquote(url.path.lstrip('/'))
    valid = (url.scheme in ('postgres', 'postgresql') and host.endswith('.neon.tech')
             and host not in ('ep-shy-truth-b9laycln.c-7.eu-central-1.aws.neon.tech', 'ep-shy-truth-b9laycln-pooler.c-7.eu-central-1.aws.neon.tech')
             and '-pooler.' not in host and host == os.environ['ALSVID_RESTORE_DB_HOST'].lower()
             and name == os.environ['ALSVID_RESTORE_DB_NAME'] and name != 'ALSVID Production'
             and not url.query and not url.fragment)
    values = {'host': host, 'port': str(url.port or 5432), 'dbname': name,
              'user': unquote(url.username or ''), 'password': unquote(url.password or ''), 'sslmode': 'require'}
    valid = valid and bool(name and values['user'] and values['password']) and all('\n' not in v and '\r' not in v for v in values.values())
except (ValueError, UnicodeError):
    valid = False
if not valid:
    raise SystemExit('Restore target must match the explicitly identified isolated direct Neon endpoint and database')
if any(ord(char) < 32 or ord(char) == 127 for value in values.values() for char in value):
    raise SystemExit('Restore URL contains an unsupported control character')
def quote(value):
    return "'" + value.replace('\\', '\\\\').replace("'", "\\'") + "'"
with open(os.environ['ALSVID_RESTORE_SERVICE_FILE'], 'w', encoding='utf-8') as output:
    output.write('[alsvid_restore]\n')
    for key, value in values.items(): output.write(f'{key}={quote(value)}\n')
PY
rclone copyto "$ALSVID_BACKUP_OBJECT" "$tmp_dir/backup.dump.age"
rclone copyto "${ALSVID_BACKUP_OBJECT}.sha256" "$tmp_dir/backup.sha256"
snapshot_name=${ALSVID_BACKUP_OBJECT##*/}
python3 - "$tmp_dir/backup.sha256" "$tmp_dir/backup.dump.age" "$snapshot_name" <<'PY'
import hashlib, pathlib, re, sys
manifest = pathlib.Path(sys.argv[1]).read_text(encoding='ascii')
match = re.fullmatch(r'([0-9a-f]{64})  ([^\r\n]+)\n?', manifest)
if not match:
    raise SystemExit('Snapshot checksum manifest is malformed')
if match.group(2) != sys.argv[3]:
    raise SystemExit('Snapshot checksum filename does not match the selected R2 object')
digest_state = hashlib.sha256()
with open(sys.argv[2], 'rb') as snapshot:
    for chunk in iter(lambda: snapshot.read(1024 * 1024), b''):
        digest_state.update(chunk)
if digest_state.hexdigest() != match.group(1):
    raise SystemExit('Snapshot checksum mismatch')
PY
age -d -i "$ALSVID_AGE_IDENTITY_FILE" "$tmp_dir/backup.dump.age" | pg_restore --list > "$tmp_dir/contents.list"
test -s "$tmp_dir/contents.list"
export PGSERVICEFILE="$tmp_dir/pg_service.conf" PGCONNECT_TIMEOUT=15
# Refuse an occupied target; never drop or overwrite existing objects.
occupied=$(psql --dbname=service=alsvid_restore -X -A -t -v ON_ERROR_STOP=1 -c "SELECT (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%') + (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%') + (SELECT count(*) FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%') + (SELECT count(*) FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%') + (SELECT count(*) FROM pg_largeobject_metadata)")
schemas=$(psql --dbname=service=alsvid_restore -X -A -t -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_namespace WHERE nspname NOT IN ('pg_catalog','information_schema','public') AND nspname NOT LIKE 'pg_toast%' AND nspname NOT LIKE 'pg_temp_%'")
[[ "$occupied" == 0 && "$schemas" == 0 ]] || { echo 'Isolated target has user objects or custom schemas; restore refused' >&2; exit 1; }
age -d -i "$ALSVID_AGE_IDENTITY_FILE" "$tmp_dir/backup.dump.age" \
  | pg_restore --dbname=service=alsvid_restore --exit-on-error --single-transaction --no-owner --no-privileges &
restore_pid=$!
# If the invoking service is stopped, terminate and reap pg_restore before
# deleting its service file. PostgreSQL then rolls back its single transaction.
trap 'kill "$restore_pid" 2>/dev/null || true; wait "$restore_pid" 2>/dev/null || true; exit 143' TERM INT HUP
wait "$restore_pid"
trap - TERM INT HUP
printf 'Isolated restore completed; verify schema, counts, relationships and application behavior before accepting it.\n'
