#!/usr/bin/env bash
# 磁盘容量检查 + 告警。退出码：0 正常/提示，1 警告(>=80%)，2 严重(>=90%)，
# 3 无法判定。systemd timer 每 15 分钟跑一次，退出码进 journal；
# 配置 ALSVID_DISK_ALERT_WEBHOOK 后，警告/严重时还会 POST 一条 JSON 告警
# （飞书/企业微信/Slack 等机器人 webhook 均可接，URL 只从环境读、永不打印）。
# 同一级别 6 小时内只发一次，级别升级立即发，避免 15 分钟刷屏。
# 另外 /api/health 的 disk 字段同步暴露用量，巡检看 body 即可发现。
set -uo pipefail
path="${ALSVID_DISK_PATH:-/}"
warn_at="${ALSVID_DISK_WARN_PERCENT:-80}"
critical_at="${ALSVID_DISK_CRITICAL_PERCENT:-90}"
used=$(df -Pk "$path" | awk 'NR==2 {gsub(/%/, "", $5); print $5}')
[[ "$used" =~ ^[0-9]+$ ]] && (( used <= 100 )) || { echo 'ERROR: could not determine disk usage' >&2; exit 3; }

level=ok; code=0
if (( used >= critical_at )); then level=critical; code=2
elif (( used >= warn_at )); then level=warning; code=1
elif (( used >= 70 )); then level=notice
fi

case "$level" in
  critical) printf 'CRITICAL: disk usage %s%% on %s\n' "$used" "$path" >&2 ;;
  warning)  printf 'WARNING: disk usage %s%% on %s\n' "$used" "$path" >&2 ;;
  notice)   printf 'NOTICE: disk usage %s%% on %s\n' "$used" "$path" ;;
  *)        printf 'OK: disk usage %s%% on %s\n' "$used" "$path" ;;
esac

webhook="${ALSVID_DISK_ALERT_WEBHOOK:-}"
if [[ -n "$webhook" && ( "$level" == warning || "$level" == critical ) ]]; then
  state_file="${ALSVID_DISK_ALERT_STATE:-/tmp/alsvid-disk-alert.state}"
  now=$(date +%s)
  last_level=""; last_at=0
  if [[ -r "$state_file" ]]; then
    read -r last_level last_at < "$state_file" || true
    [[ "$last_at" =~ ^[0-9]+$ ]] || last_at=0
  fi
  if [[ "$level" != "$last_level" ]] || (( now - last_at >= 21600 )); then
    payload=$(printf '{"service":"alsvid-cx23","alert":"disk","level":"%s","usedPercent":%s,"path":"%s","text":"ALSVID CX23 disk %s: %s%% used on %s"}' \
      "$level" "$used" "$path" "$level" "$used" "$path")
    if curl -fsS --max-time 10 -H 'Content-Type: application/json' -d "$payload" "$webhook" >/dev/null 2>&1; then
      printf '%s %s\n' "$level" "$now" > "$state_file" 2>/dev/null || true
    else
      echo 'WARNING: disk alert webhook delivery failed' >&2
    fi
  fi
fi

exit "$code"
