#!/usr/bin/env bash
# Verify an encrypted R2 archive locally, decrypt only in a pipe, and stream it
# to the CX23 restore container over SSH. No plaintext dump is written to disk.
set -Eeuo pipefail
: "${ALSVID_BACKUP_OBJECT:?Set the exact encrypted R2 snapshot object}"
: "${ALSVID_AGE_IDENTITY_FILE:?Set the local age private identity file}"
: "${ALSVID_CX23_SSH_TARGET:?Set the SSH host alias or user@host}"
[[ "$ALSVID_BACKUP_OBJECT" =~ ^[A-Za-z0-9_-]+:.+\.dump\.age$ ]] || { echo 'Snapshot must be an explicit rclone object ending in .dump.age' >&2; exit 1; }
[[ "$ALSVID_CX23_SSH_TARGET" =~ ^[A-Za-z0-9_.-]+(@[A-Za-z0-9_.-]+)?$ ]] || { echo 'SSH target must be a host alias or user@host without shell arguments' >&2; exit 1; }
[[ -f "$ALSVID_AGE_IDENTITY_FILE" ]] || { echo 'Local age identity file was not found' >&2; exit 1; }
for tool in age pg_restore rclone ssh python3 awk; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }; done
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
[[ "$restore_version" =~ ^pg_restore\ \(PostgreSQL\)\ 18([.[:space:]]|$) ]] || { echo 'PostgreSQL 18 pg_restore is required on the operator workstation' >&2; exit 1; }

umask 077
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT
rclone copyto "$ALSVID_BACKUP_OBJECT" "$tmp_dir/snapshot.dump.age"
rclone copyto "${ALSVID_BACKUP_OBJECT}.sha256" "$tmp_dir/snapshot.sha256"
snapshot_name=${ALSVID_BACKUP_OBJECT##*/}
python3 - "$tmp_dir/snapshot.sha256" "$tmp_dir/snapshot.dump.age" "$snapshot_name" <<'PY'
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
digest = digest_state.hexdigest()
if digest != match.group(1):
    raise SystemExit('Snapshot checksum mismatch')
PY

# Fully authenticate/decrypt and inspect the custom archive before connecting
# to the target. Both passes stream plaintext and leave only ciphertext on disk.
age --decrypt --identity "$ALSVID_AGE_IDENTITY_FILE" "$tmp_dir/snapshot.dump.age" \
  | pg_restore --list - >/dev/null

age --decrypt --identity "$ALSVID_AGE_IDENTITY_FILE" "$tmp_dir/snapshot.dump.age" \
  | ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes -o ClearAllForwardings=yes \
    "$ALSVID_CX23_SSH_TARGET" \
    docker compose --project-directory /opt/alsvid \
      --env-file /opt/alsvid/config/cx23.env \
      -f /opt/alsvid/infra/docker-compose.cx23.yml \
      -f /opt/alsvid/infra/docker-compose.cx23-backup.yml \
      --profile restore run --rm -T restore

printf 'Encrypted snapshot verified locally and streamed to CX23 over SSH. Confirm the restore output and complete post-restore acceptance before cutover.\n'
