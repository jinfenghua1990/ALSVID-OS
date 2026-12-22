#!/usr/bin/env bash
# Run on CX23 with a dedicated read-only backup role and private R2 bucket.
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL for the intended CX23 database}"
: "${ALSVID_BACKUP_DB_HOST:?Set the expected database host}"
: "${ALSVID_BACKUP_DB_NAME:?Set the expected database name}"
: "${ALSVID_BACKUP_RECIPIENT:?Set the age public recipient}"
: "${ALSVID_BACKUP_DESTINATION:?Set the rclone remote and backup prefix}"
for tool in pg_dump age rclone sha256sum python3; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }; done
[[ "$ALSVID_BACKUP_DESTINATION" =~ ^[a-zA-Z0-9_-]+:.+ ]] || { echo 'Backup destination must be an explicit rclone remote and prefix' >&2; exit 1; }
DATABASE_URL="$DATABASE_URL" ALSVID_BACKUP_DB_HOST="$ALSVID_BACKUP_DB_HOST" ALSVID_BACKUP_DB_NAME="$ALSVID_BACKUP_DB_NAME" python3 - <<'PY'
import os
import sys
from urllib.parse import urlsplit, unquote
try:
    url = urlsplit(os.environ['DATABASE_URL'])
    valid = (url.scheme in ('postgres', 'postgresql')
             and url.hostname == os.environ['ALSVID_BACKUP_DB_HOST'].lower()
             and unquote(url.path.lstrip('/')) == os.environ['ALSVID_BACKUP_DB_NAME']
             and unquote(url.username or '') == 'alsvid_backup'
             and not url.query and not url.fragment)
except (ValueError, UnicodeError):
    valid = False
if not valid:
    print('Backup database URL must match the explicitly configured target and use the alsvid_backup role', file=sys.stderr)
    sys.exit(1)
PY
dump_version=$(pg_dump --version)
[[ "$dump_version" =~ ^pg_dump\ \(PostgreSQL\)\ 18([.[:space:]]|$) ]] || { echo 'PostgreSQL 18 pg_dump is required for the CX23 PostgreSQL 18 backup' >&2; exit 1; }
umask 077
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT
DATABASE_URL="$DATABASE_URL" ALSVID_BACKUP_SERVICE_FILE="$tmp_dir/pg_service.conf" python3 - <<'PY'
import os
from urllib.parse import unquote, urlsplit
url = urlsplit(os.environ['DATABASE_URL'])
values = {'host': url.hostname, 'port': str(url.port or 5432),
          'dbname': unquote(url.path.lstrip('/')),
          'user': unquote(url.username or ''), 'password': unquote(url.password or '')}
if not values['user'] or not values['password'] or any('\n' in value or '\r' in value for value in values.values()):
    raise SystemExit('Backup URL requires valid user and password without line breaks')
if any(ord(char) < 32 or ord(char) == 127 for value in values.values() for char in value):
    raise SystemExit('Backup URL contains an unsupported control character')
def quote(value):
    return "'" + value.replace('\\', '\\\\').replace("'", "\\'") + "'"
with open(os.environ['ALSVID_BACKUP_SERVICE_FILE'], 'w', encoding='utf-8') as output:
    output.write('[alsvid_backup]\n')
    for key, value in values.items():
        output.write(f'{key}={quote(value)}\n')
PY
stamp=$(date -u +%Y%m%dT%H%M%SZ)
file="alsvid-${stamp}-$(basename "$tmp_dir").dump.age"
# pipefail prevents a failed dump from being treated as a valid backup.
PGSERVICEFILE="$tmp_dir/pg_service.conf" PGCONNECT_TIMEOUT=15 pg_dump --no-password --dbname=service=alsvid_backup --format=custom --no-owner --no-privileges | age -r "$ALSVID_BACKUP_RECIPIENT" -o "$tmp_dir/$file"
test -s "$tmp_dir/$file"
(cd "$tmp_dir" && sha256sum "$file" > "$file.sha256")
rclone copyto "$tmp_dir/$file" "${ALSVID_BACKUP_DESTINATION%/}/$file"
# Download and compare ciphertext, rather than assuming a successful upload implies integrity.
rclone cat "${ALSVID_BACKUP_DESTINATION%/}/$file" | sha256sum | awk '{print $1}' > "$tmp_dir/remote.sha256"
awk '{print $1}' "$tmp_dir/$file.sha256" | cmp -s - "$tmp_dir/remote.sha256" || { echo 'Remote backup checksum mismatch' >&2; exit 1; }
rclone copyto "$tmp_dir/$file.sha256" "${ALSVID_BACKUP_DESTINATION%/}/$file.sha256"
printf 'Backup uploaded and checksum verified: %s\n' "$file"
