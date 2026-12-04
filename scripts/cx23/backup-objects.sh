#!/usr/bin/env bash
# R2 -> CX23 -> Google Drive. Changed/deleted objects are retained in versioned history.
set -Eeuo pipefail
: "${ALSVID_BACKUP_VERSION:?Set the shared backup batch version}"
: "${ALSVID_OBJECT_SOURCE:?Set the R2 source, e.g. r2:bucket-name}"
: "${ALSVID_OBJECT_LOCAL_ROOT:?Set the persistent CX23 object backup directory}"
: "${ALSVID_OBJECT_DRIVE_DESTINATION:?Set the Google Drive object destination}"
: "${RCLONE_CONFIG:?Set the protected rclone configuration file}"
[[ "$ALSVID_BACKUP_VERSION" =~ ^[0-9]{4}\.[0-9]{4}\.[0-9]{4}$ ]] || { echo 'Invalid backup version; expected YYYY.MMDD.HHmm' >&2; exit 1; }
[[ "$ALSVID_OBJECT_SOURCE" =~ ^r2:[A-Za-z0-9._-]+/?$ ]] || { echo 'Object source must be an explicit R2 remote and bucket' >&2; exit 1; }
[[ "$ALSVID_OBJECT_DRIVE_DESTINATION" =~ ^gdrive:.+ ]] || { echo 'Object archive destination must use the gdrive remote' >&2; exit 1; }
[[ -f "$RCLONE_CONFIG" ]] || { echo 'rclone configuration file not found' >&2; exit 1; }
for tool in rclone python3; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }; done
umask 077
root=$(realpath -m "$ALSVID_OBJECT_LOCAL_ROOT")
case "$root" in /var/lib/alsvid-backups/objects) ;; *) echo 'Object backup path must remain under /var/lib/alsvid-backups/objects' >&2; exit 1 ;; esac
current="$root/current"
history="$root/history"
version="$ALSVID_BACKUP_VERSION"
drive_current="${ALSVID_OBJECT_DRIVE_DESTINATION%/}/current"
drive_history="${ALSVID_OBJECT_DRIVE_DESTINATION%/}/history"
state_writer=/usr/local/bin/alsvid-record-backup-state
record() {
  local node="$1" status="$2" message="${3:-}" bytes_value="${4:-}" items_value="${5:-}" verified_value="${6:-}"
  local args=(--chain objects --node "$node" --status "$status" --version "$version")
  [[ -n "$message" ]] && args+=(--message "$message")
  [[ -n "$bytes_value" ]] && args+=(--bytes "$bytes_value")
  [[ -n "$items_value" ]] && args+=(--items "$items_value")
  [[ -n "$verified_value" ]] && args+=(--verified "$verified_value")
  python3 "$state_writer" "${args[@]}" >/dev/null
}
mkdir -p "$current" "$history"
stage=cx23
record cx23 running
cleanup() {
  local code=$?
  if [[ "$code" != "0" ]]; then record "$stage" failed "对象备份任务失败，退出码 $code" || true; fi
}
trap cleanup EXIT

# Refuse a first/large sync that could consume the server's operating-system reserve.
source_size_json=$(rclone size "$ALSVID_OBJECT_SOURCE" --json)
read -r source_bytes source_items < <(python3 -c 'import json,sys; d=json.load(sys.stdin); print(int(d.get("bytes",0)), int(d.get("count",0)))' <<< "$source_size_json")
available_bytes=$(df -PB1 "$root" | awk 'NR==2 {print $4}')
reserve_bytes="${ALSVID_OBJECT_MIN_FREE_BYTES:-5368709120}"
[[ "$source_bytes" =~ ^[0-9]+$ && "$available_bytes" =~ ^[0-9]+$ && "$reserve_bytes" =~ ^[0-9]+$ ]] || { echo 'Could not determine CX23 backup storage capacity' >&2; exit 1; }
if (( available_bytes < source_bytes + reserve_bytes )); then
  echo "Insufficient CX23 disk space for a safe object backup: need at least $((source_bytes + reserve_bytes)) bytes free; have $available_bytes" >&2
  exit 1
fi

# A sync with --backup-dir moves overwritten/deleted destination files into a dated history folder.
rclone sync "$ALSVID_OBJECT_SOURCE" "$current" \
  --backup-dir "$history/$version" --create-empty-src-dirs --checksum \
  --transfers 4 --checkers 8 --retries 3 --low-level-retries 10
rclone check "$ALSVID_OBJECT_SOURCE" "$current" --one-way
size_json=$(rclone size "$current" --json)
read -r bytes items < <(python3 -c 'import json,sys; d=json.load(sys.stdin); print(int(d.get("bytes",0)), int(d.get("count",0)))' <<< "$size_json")
record cx23 success "" "$bytes" "$items" true

if [[ "${ALSVID_BACKUP_DRIVE_ARCHIVE:-0}" != "1" ]]; then
  printf 'Object first backup complete on CX23; Google Drive archive is scheduled daily. version=%s\n' "$version"
  exit 0
fi

stage=drive
record drive running
rclone sync "$current" "$drive_current" \
  --backup-dir "$drive_history/$version" --create-empty-src-dirs --checksum \
  --transfers 4 --checkers 8 --retries 3 --low-level-retries 10
if find "$history" -type f -print -quit | grep -q .; then
  rclone copy "$history" "$drive_history" --create-empty-src-dirs --transfers 4 --checkers 8
  rclone check "$history" "$drive_history" --one-way
fi
rclone check "$current" "$drive_current" --one-way
drive_size=$(rclone size "$drive_current" --json)
read -r drive_bytes drive_items < <(python3 -c 'import json,sys; d=json.load(sys.stdin); print(int(d.get("bytes",0)), int(d.get("count",0)))' <<< "$drive_size")
record drive success "" "$drive_bytes" "$drive_items" true

printf 'Object backup complete: version=%s CX23=%s bytes/%s files GoogleDrive=%s bytes/%s files\n' \
  "$version" "$bytes" "$items" "$drive_bytes" "$drive_items"
