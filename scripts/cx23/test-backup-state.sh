#!/usr/bin/env bash
set -Eeuo pipefail
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT
export ALSVID_BACKUP_STATE_FILE="$tmp_dir/state.json"
writer="$script_dir/record-backup-state.py"

python3 "$writer" --chain objects --node cx23 --status running --version 2026.1204.2309
python3 "$writer" --chain objects --node cx23 --status success --version 2026.1204.2309 --bytes 1024 --items 3 --verified true
python3 - "$ALSVID_BACKUP_STATE_FILE" <<'PY'
import json, pathlib, sys
state = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))
node = state['chains']['objects']['nodes']['cx23']
assert state['versionFormat'] == 'YYYY.MMDD.HHmm'
assert state['timeZone'] == 'Asia/Shanghai'
assert node['version'] == '2026.1204.2309'
assert node['status'] == 'success'
assert node['bytes'] == 1024 and node['items'] == 3 and node['verified'] is True
assert node['completedAt'].endswith('+08:00')
assert state['history'][0]['id'] == 'objects:cx23:2026.1204.2309'
PY

if python3 "$writer" --chain objects --node cx23 --status success --version 2026-1204-2309; then
  echo 'Invalid backup version was accepted' >&2
  exit 1
fi

printf 'corrupt-manifest' > "$ALSVID_BACKUP_STATE_FILE"
if python3 "$writer" --chain objects --node cx23 --status success --version 2026.1204.2310; then
  echo 'Corrupt backup history was overwritten' >&2
  exit 1
fi
[[ "$(cat "$ALSVID_BACKUP_STATE_FILE")" == "corrupt-manifest" ]]
echo 'Backup state tests passed'
