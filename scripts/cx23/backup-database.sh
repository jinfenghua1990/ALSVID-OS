#!/usr/bin/env bash
# CX23 PostgreSQL -> dedicated Neon backup database -> encrypted Google Drive archive.
set -Eeuo pipefail
: "${DATABASE_URL:?Set the CX23 read-only backup database URL}"
: "${ALSVID_BACKUP_DB_HOST:?Set the expected CX23 database host}"
: "${ALSVID_BACKUP_DB_NAME:?Set the expected CX23 database name}"
: "${ALSVID_NEON_BACKUP_URL:?Set the dedicated ALSVID-Backup Neon URL}"
: "${ALSVID_NEON_BACKUP_HOST:?Set the dedicated Neon endpoint host}"
: "${ALSVID_BACKUP_RECIPIENT:?Set the age public recipient}"
: "${ALSVID_DATABASE_DRIVE_DESTINATION:?Set the Google Drive database destination}"
: "${ALSVID_BACKUP_VERSION:?Set the shared backup batch version}"
[[ "$ALSVID_BACKUP_VERSION" =~ ^[0-9]{4}\.[0-9]{4}\.[0-9]{4}$ ]] || { echo 'Invalid backup version; expected YYYY.MMDD.HHmm' >&2; exit 1; }
[[ "$ALSVID_NEON_BACKUP_HOST" == "ep-bitter-band-bgozh9nt.c-9.eu-central-1.aws.neon.tech" ]] || { echo 'Neon target is not the dedicated ALSVID-Backup project' >&2; exit 1; }
[[ "$ALSVID_DATABASE_DRIVE_DESTINATION" =~ ^gdrive:.+ ]] || { echo 'Database archive destination must use the gdrive remote' >&2; exit 1; }
for tool in pg_dump pg_restore psql age rclone sha256sum python3; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }; done
for tool in pg_dump pg_restore psql; do
  output=$("$tool" --version)
  [[ "$output" =~ PostgreSQL\ 18([.[:space:]]|$) ]] || { echo "PostgreSQL 18 $tool is required" >&2; exit 1; }
done
umask 077
tmp_dir=$(mktemp -d)
DATABASE_URL="$DATABASE_URL" ALSVID_NEON_BACKUP_URL="$ALSVID_NEON_BACKUP_URL" \
ALSVID_BACKUP_DB_HOST="$ALSVID_BACKUP_DB_HOST" ALSVID_BACKUP_DB_NAME="$ALSVID_BACKUP_DB_NAME" \
ALSVID_NEON_BACKUP_HOST="$ALSVID_NEON_BACKUP_HOST" ALSVID_PGSERVICE_FILE="$tmp_dir/pg_service.conf" python3 - <<'PY'
import os
import sys
from urllib.parse import unquote, urlsplit

def parse(name):
    try:
        url = urlsplit(os.environ[name])
        return {
            'host': url.hostname or '',
            'port': str(url.port or 5432),
            'dbname': unquote(url.path.lstrip('/')),
            'user': unquote(url.username or ''),
            'password': unquote(url.password or ''),
            'query': url.query,
            'fragment': url.fragment,
            'scheme': url.scheme,
        }
    except (ValueError, UnicodeError):
        raise SystemExit(f'{name} is invalid')

source = parse('DATABASE_URL')
target = parse('ALSVID_NEON_BACKUP_URL')
source_ok = (source['scheme'] in ('postgres', 'postgresql')
             and source['host'].lower() == os.environ['ALSVID_BACKUP_DB_HOST'].lower()
             and source['dbname'] == os.environ['ALSVID_BACKUP_DB_NAME']
             and source['user'] == 'alsvid_backup'
             and bool(source['password']) and not source['query'] and not source['fragment'])
target_ok = (target['scheme'] in ('postgres', 'postgresql')
             and target['host'].lower() == os.environ['ALSVID_NEON_BACKUP_HOST'].lower()
             and target['dbname'] == 'alsvid_backup'
             and target['user'] == 'alsvid_backup'
             and bool(target['password']) and not target['fragment'])
if not source_ok:
    raise SystemExit('Source must be the internal CX23 database using the dedicated alsvid_backup role')
if not target_ok:
    raise SystemExit('Target must be the isolated ALSVID-Backup Neon project/database/role')
for values in (source, target):
    if any(any(ord(ch) < 32 or ord(ch) == 127 for ch in str(value)) for value in values.values()):
        raise SystemExit('Database URL contains an unsupported control character')

def quote(value):
    return "'" + str(value).replace('\\', '\\\\').replace("'", "\\'") + "'"

with open(os.environ['ALSVID_PGSERVICE_FILE'], 'w', encoding='utf-8') as output:
    output.write('[alsvid_cx23_source]\n')
    for key in ('host','port','dbname','user','password'):
        output.write(f'{key}={quote(source[key])}\n')
    output.write('sslmode=disable\n')
    output.write('\n[alsvid_neon_backup]\n')
    for key in ('host','port','dbname','user','password'):
        output.write(f'{key}={quote(target[key])}\\n')
    output.write('sslmode=verify-full\nsslrootcert=system\n')
os.chmod(os.environ['ALSVID_PGSERVICE_FILE'], 0o600)
PY

version="$ALSVID_BACKUP_VERSION"
filename="ALSVID-DB-$version.dump.age"
archive="$tmp_dir/$filename"
fifo="$tmp_dir/database.dump.pipe"
state_writer=/usr/local/bin/alsvid-record-backup-state
record() {
  local node="$1" status="$2" message="${3:-}" bytes_value="${4:-}" verified_value="${5:-}"
  local args=(--chain database --node "$node" --status "$status" --version "$version")
  [[ -n "$message" ]] && args+=(--message "$message")
  [[ -n "$bytes_value" ]] && args+=(--bytes "$bytes_value" --items 1)
  [[ -n "$verified_value" ]] && args+=(--verified "$verified_value")
  python3 "$state_writer" "${args[@]}" >/dev/null
}
stage=neon
cleanup() {
  local exit_code=$?
  if [[ "$exit_code" != 0 ]]; then record "$stage" failed "数据库备份任务失败，退出码 $exit_code" || true; fi
  rm -rf "$tmp_dir"
  exit "$exit_code"
}
trap cleanup EXIT
record neon running
: "${ALSVID_NEON_BACKUP_MAX_BYTES:?Set the safe Neon database size ceiling}"
[[ "$ALSVID_NEON_BACKUP_MAX_BYTES" =~ ^[0-9]+$ ]] && (( ALSVID_NEON_BACKUP_MAX_BYTES > 0 && ALSVID_NEON_BACKUP_MAX_BYTES <= 1073741824 )) || { echo 'Neon backup size ceiling must be between 1 byte and 1 GiB' >&2; exit 1; }
source_database_size=$(PGSERVICEFILE="$tmp_dir/pg_service.conf" PGCONNECT_TIMEOUT=15 \
  psql --dbname=service=alsvid_cx23_source -X -qAt -v ON_ERROR_STOP=1 \
  -c "SELECT pg_database_size(current_database())")
[[ "$source_database_size" =~ ^[0-9]+$ ]] || { echo 'Could not determine CX23 database size' >&2; exit 1; }
if (( source_database_size > ALSVID_NEON_BACKUP_MAX_BYTES )); then
  echo "CX23 database is larger than the safe Neon free-tier backup ceiling: $source_database_size bytes" >&2
  exit 1
fi
if [[ "${ALSVID_BACKUP_DRIVE_ARCHIVE:-0}" == "1" ]]; then
  mkfifo "$fifo"
  age -r "$ALSVID_BACKUP_RECIPIENT" -o "$archive" < "$fifo" &
  age_pid=$!
  set +e
  PGSERVICEFILE="$tmp_dir/pg_service.conf" PGCONNECT_TIMEOUT=15 \
    pg_dump --no-password --dbname=service=alsvid_cx23_source --format=custom --compress=6 --no-owner --no-privileges \
    | tee "$fifo" \
    | PGSERVICEFILE="$tmp_dir/pg_service.conf" PGCONNECT_TIMEOUT=20 pg_restore \
        --dbname=service=alsvid_neon_backup --clean --if-exists --exit-on-error \
        --single-transaction --no-owner --no-privileges -
  pipeline_status=$?
  wait "$age_pid"
  age_status=$?
  set -e
  [[ "$pipeline_status" == 0 && "$age_status" == 0 && -s "$archive" ]] || { echo 'Database dump, Neon restore, or archive encryption failed' >&2; exit 1; }
else
  set +e
  PGSERVICEFILE="$tmp_dir/pg_service.conf" PGCONNECT_TIMEOUT=15 \
    pg_dump --no-password --dbname=service=alsvid_cx23_source --format=custom --compress=6 --no-owner --no-privileges \
    | PGSERVICEFILE="$tmp_dir/pg_service.conf" PGCONNECT_TIMEOUT=20 pg_restore \
        --dbname=service=alsvid_neon_backup --clean --if-exists --exit-on-error \
        --single-transaction --no-owner --no-privileges -
  pipeline_status=$?
  set -e
  [[ "$pipeline_status" == 0 ]] || { echo 'Database dump or Neon restore failed' >&2; exit 1; }
fi

PGSERVICEFILE="$tmp_dir/pg_service.conf" PGCONNECT_TIMEOUT=20 \
  psql --dbname=service=alsvid_neon_backup -X -qAt -v ON_ERROR_STOP=1 \
  -c "SELECT current_database() = 'alsvid_backup' AND to_regclass('alsvid_v2.schema_migrations') IS NOT NULL" \
  | grep -qx t || { echo 'Neon backup database validation failed' >&2; exit 1; }
database_size=$(PGSERVICEFILE="$tmp_dir/pg_service.conf" PGCONNECT_TIMEOUT=20 \
  psql --dbname=service=alsvid_neon_backup -X -qAt -v ON_ERROR_STOP=1 \
  -c "SELECT pg_database_size(current_database())")
[[ "$database_size" =~ ^[0-9]+$ ]] && (( database_size <= ALSVID_NEON_BACKUP_MAX_BYTES )) || { echo 'Neon backup database exceeded its configured safe size ceiling' >&2; exit 1; }
record neon success "" "$database_size" true

if [[ "${ALSVID_BACKUP_DRIVE_ARCHIVE:-0}" != "1" ]]; then
  printf 'Database first backup complete in Neon; Google Drive archive is scheduled daily. version=%s\n' "$version"
  trap - ERR
  exit 0
fi

stage=drive
record drive running
archive_size=$(stat -c '%s' "$archive")
(cd "$tmp_dir" && sha256sum "$filename" > "$filename.sha256")
destination="${ALSVID_DATABASE_DRIVE_DESTINATION%/}"
rclone copyto "$archive" "$destination/$filename"
rclone copyto "$archive.sha256" "$destination/$filename.sha256"
rclone cat "$destination/$filename" | sha256sum | awk '{print $1}' > "$tmp_dir/remote.sha256"
awk '{print $1}' "$archive.sha256" | cmp -s - "$tmp_dir/remote.sha256" || { echo 'Google Drive database backup checksum mismatch' >&2; exit 1; }
record drive success "" "$archive_size" true
trap - ERR
printf 'Database backup complete: version=%s Neon=verified GoogleDrive=verified bytes=%s\n' "$version" "$archive_size"
