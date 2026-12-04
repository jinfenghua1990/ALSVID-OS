#!/usr/bin/env bash
# One hourly backup batch. Both chains share the same Beijing-time version.
set -Eeuo pipefail
: "${RCLONE_CONFIG:?Set the protected rclone configuration file}"
for tool in date flock python3; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }; done
state_file="${ALSVID_BACKUP_STATE_FILE:-/var/lib/alsvid-backups/state.json}"
mkdir -p "$(dirname "$state_file")"
exec 9>/var/lib/alsvid-backups/run.lock
flock -n 9 || { echo 'An ALSVID backup batch is already running' >&2; exit 1; }
export ALSVID_BACKUP_VERSION="$(TZ=Asia/Shanghai date '+%Y.%m%d.%H%M')"
# First-layer copies run hourly. Run the Drive archive once per Beijing day, and retry on the next hourly batch if it failed.
export ALSVID_BACKUP_DRIVE_ARCHIVE=1
today="$(TZ=Asia/Shanghai date '+%F')"
if [[ -s "$state_file" ]]; then
  set +e
  python3 - "$state_file" "$today" <<'PY'
import json, pathlib, sys
try:
    state = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))
except (OSError, json.JSONDecodeError) as error:
    raise SystemExit(2) from error
if not isinstance(state, dict):
    raise SystemExit(2)
for chain_name in ('objects', 'database'):
    node = (((state.get('chains') or {}).get(chain_name) or {}).get('nodes') or {}).get('drive') or {}
    completed = str(node.get('completedAt') or '')
    if node.get('status') != 'success' or not completed.startswith(sys.argv[2]):
        raise SystemExit(1)
raise SystemExit(0)
PY
  archive_check=$?
  set -e
  if [[ "$archive_check" == "0" ]]; then ALSVID_BACKUP_DRIVE_ARCHIVE=0
  elif [[ "$archive_check" != "1" ]]; then echo 'Backup status manifest could not be checked safely' >&2; exit 1
  fi
fi
[[ "$ALSVID_BACKUP_VERSION" =~ ^[0-9]{4}\.[0-9]{4}\.[0-9]{4}$ ]] || { echo 'Could not create a valid Beijing-time backup version' >&2; exit 1; }
if [[ -s "$state_file" ]]; then
  if python3 - "$state_file" "$ALSVID_BACKUP_VERSION" <<'PY'
import json, pathlib, sys
try:
    state = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))
except (OSError, json.JSONDecodeError) as error:
    raise SystemExit('Backup status manifest is unreadable or corrupt; refusing to overwrite history.') from error
if not isinstance(state, dict):
    raise SystemExit('Backup status manifest has an invalid structure; refusing to overwrite history.')
version = sys.argv[2]
for chain in (state.get('chains') or {}).values():
    for node in (chain.get('nodes') or {}).values():
        if isinstance(node, dict) and node.get('version') == version:
            raise SystemExit(3)
PY
  then
    :
  else
    status=$?
    if [[ "$status" == "3" ]]; then echo "Backup version $ALSVID_BACKUP_VERSION already exists; refusing to overwrite it" >&2; exit 1; fi
    echo 'Backup status manifest could not be checked safely' >&2
    exit 1
  fi
fi

set +e
/usr/local/bin/alsvid-backup-database
database_status=$?
/usr/local/bin/alsvid-backup-objects
objects_status=$?
set -e

if [[ "$database_status" != 0 || "$objects_status" != 0 ]]; then
  printf 'ALSVID backup batch incomplete: version=%s database_exit=%s objects_exit=%s\n' \
    "$ALSVID_BACKUP_VERSION" "$database_status" "$objects_status" >&2
  exit 1
fi
printf 'ALSVID backup batch completed: version=%s\n' "$ALSVID_BACKUP_VERSION"
