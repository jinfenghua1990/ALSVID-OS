#!/usr/bin/env bash
# Export the known Neon production database as an age-encrypted R2 object.
# This reads production business data; run only after separate authorization.
# The migration uses one full snapshot, not incremental replication. Keep all source writers frozen through target validation and cutover.
set -euo pipefail
: "${DATABASE_URL:?Set the direct Neon production DATABASE_URL}"
: "${ALSVID_BACKUP_RECIPIENT:?Set the age public recipient}"
: "${ALSVID_BACKUP_DESTINATION:?Set the private R2 remote and prefix}"
: "${PGSSLROOTCERT:?Set a trusted CA bundle for Neon TLS verification}"
[[ "${ALSVID_ALLOW_PRODUCTION_EXPORT:-}" == YES ]] || { echo 'Set ALSVID_ALLOW_PRODUCTION_EXPORT=YES only after separately authorizing a production export' >&2; exit 1; }
[[ "${ALSVID_SOURCE_WRITES_FROZEN:-}" == YES ]] || { echo 'Set ALSVID_SOURCE_WRITES_FROZEN=YES only after all source writes are stopped' >&2; exit 1; }
[[ -f "$PGSSLROOTCERT" ]] || { echo 'Trusted PostgreSQL CA bundle was not found' >&2; exit 1; }
[[ "$ALSVID_BACKUP_DESTINATION" =~ ^[a-zA-Z0-9_-]+:.+ ]] || { echo 'Backup destination must be an explicit rclone remote and prefix' >&2; exit 1; }
for tool in pg_dump age rclone sha256sum python3; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }; done
dump_version=$(pg_dump --version)
[[ "$dump_version" =~ ^pg_dump\ \(PostgreSQL\)\ 18([.[:space:]]|$) ]] || { echo 'PostgreSQL 18 pg_dump is required' >&2; exit 1; }

umask 077
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT
DATABASE_URL="$DATABASE_URL" PGSSLROOTCERT="$PGSSLROOTCERT" ALSVID_SOURCE_SERVICE_FILE="$tmp_dir/pg_service.conf" python3 - <<'PY'
import os
import sys
from urllib.parse import unquote, urlsplit

expected_host = 'ep-shy-truth-b9laycln.c-7.eu-central-1.aws.neon.tech'
try:
    url = urlsplit(os.environ['DATABASE_URL'])
    values = {'host': url.hostname or '', 'port': str(url.port or 5432),
              'dbname': unquote(url.path.lstrip('/')), 'user': unquote(url.username or ''),
              'password': unquote(url.password or ''), 'sslmode': 'verify-full',
              'sslrootcert': os.environ['PGSSLROOTCERT']}
    valid = (url.scheme in ('postgres', 'postgresql') and values['host'] == expected_host
             and values['dbname'] == 'ALSVID Production' and '-pooler.' not in values['host']
             and not url.query and not url.fragment and values['user'] and values['password']
             and 'REPLACE' not in values['user'] and 'REPLACE' not in values['password']
             and all('\n' not in value and '\r' not in value for value in values.values()))
except (ValueError, UnicodeError):
    valid = False
if not valid:
    print('Source URL must identify the direct Neon ALSVID Production database; URL query parameters are not accepted', file=sys.stderr)
    sys.exit(1)
if any(ord(char) < 32 or ord(char) == 127 for value in values.values() for char in value):
    raise SystemExit('Source URL contains an unsupported control character')
def quote(value):
    return "'" + value.replace('\\', '\\\\').replace("'", "\\'") + "'"
with open(os.environ['ALSVID_SOURCE_SERVICE_FILE'], 'w', encoding='utf-8') as output:
    output.write('[alsvid_source]\n')
    for key, value in values.items(): output.write(f'{key}={quote(value)}\n')
PY

stamp=$(date -u +%Y%m%dT%H%M%SZ)
file="alsvid-production-${stamp}-$(basename "$tmp_dir").dump.age"
object="${ALSVID_BACKUP_DESTINATION%/}/$file"
# pg_dump custom format is compressed; age is the only local output, never plaintext.
PGSERVICEFILE="$tmp_dir/pg_service.conf" PGCONNECT_TIMEOUT=15 \
  pg_dump --no-password --dbname=service=alsvid_source --format=custom --no-owner --no-privileges \
  | age -r "$ALSVID_BACKUP_RECIPIENT" -o "$tmp_dir/$file"
test -s "$tmp_dir/$file"
(cd "$tmp_dir" && sha256sum "$file" > "$file.sha256")
rclone copyto "$tmp_dir/$file" "$object"
rclone cat "$object" | sha256sum | awk '{print $1}' > "$tmp_dir/remote.sha256"
awk '{print $1}' "$tmp_dir/$file.sha256" | cmp -s - "$tmp_dir/remote.sha256" || { echo 'Remote migration snapshot checksum mismatch' >&2; exit 1; }
rclone copyto "$tmp_dir/$file.sha256" "${ALSVID_BACKUP_DESTINATION%/}/$file.sha256"
printf 'Encrypted production snapshot uploaded and checksum verified.\nObject: %s\nSHA-256: %s\n' "$object" "$(awk '{print $1}' "$tmp_dir/$file.sha256")"
