#!/usr/bin/env bash
# Read-only capacity check. The monitoring service must forward nonzero exits.
set -euo pipefail
path="${ALSVID_DISK_PATH:-/}"
used=$(df -Pk "$path" | awk 'NR==2 {gsub(/%/, "", $5); print $5}')
[[ "$used" =~ ^[0-9]+$ ]] && (( used <= 100 )) || { echo 'ERROR: could not determine disk usage' >&2; exit 3; }
if (( used >= 90 )); then
  printf 'CRITICAL: disk usage %s%% on %s\n' "$used" "$path" >&2; exit 2
elif (( used >= 80 )); then
  printf 'WARNING: disk usage %s%% on %s\n' "$used" "$path" >&2; exit 1
elif (( used >= 70 )); then
  printf 'NOTICE: disk usage %s%% on %s\n' "$used" "$path"; exit 0
fi
printf 'OK: disk usage %s%% on %s\n' "$used" "$path"
