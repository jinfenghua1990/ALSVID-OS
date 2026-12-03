#!/usr/bin/env bash
# Validate encrypted backup and archive structure without connecting to a database.
set -euo pipefail
: "${ALSVID_BACKUP_OBJECT:?Set the exact rclone object path ending in .dump.age}"
: "${ALSVID_AGE_IDENTITY_FILE:?Set the age private identity file path}"
[[ "$ALSVID_BACKUP_OBJECT" == *.dump.age ]] || { echo 'Expected a .dump.age object' >&2; exit 1; }
[[ -f "$ALSVID_AGE_IDENTITY_FILE" ]] || { echo 'Age identity file not found' >&2; exit 1; }
for tool in rclone age pg_restore python3; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }; done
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
rclone copyto "$ALSVID_BACKUP_OBJECT" "$tmp_dir/backup.dump.age"
rclone copyto "${ALSVID_BACKUP_OBJECT}.sha256" "$tmp_dir/backup.sha256"
snapshot_name=${ALSVID_BACKUP_OBJECT##*/}
python3 - "$tmp_dir/backup.sha256" "$tmp_dir/backup.dump.age" "$snapshot_name" <<'PY'
import hashlib, pathlib, re, sys
manifest = pathlib.Path(sys.argv[1]).read_text(encoding='ascii')
match = re.fullmatch(r'([0-9a-f]{64})  ([^\r\n]+)\n?', manifest)
if not match:
    raise SystemExit('Backup checksum manifest is malformed')
if match.group(2) != sys.argv[3]:
    raise SystemExit('Backup checksum filename does not match the selected R2 object')
digest_state = hashlib.sha256()
with open(sys.argv[2], 'rb') as snapshot:
    for chunk in iter(lambda: snapshot.read(1024 * 1024), b''):
        digest_state.update(chunk)
if digest_state.hexdigest() != match.group(1):
    raise SystemExit('Backup checksum mismatch')
PY
age -d -i "$ALSVID_AGE_IDENTITY_FILE" "$tmp_dir/backup.dump.age" | pg_restore --list > "$tmp_dir/contents.list"
test -s "$tmp_dir/contents.list"
printf 'Backup checksum, decryption and archive listing verified. A restore drill is still required.\n'
