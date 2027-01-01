#!/usr/bin/env bash
# 磁盘防满工具单测：假 docker / df / curl，不碰真实 Docker 与磁盘。
# 覆盖：保留最近四版、容器引用保护、当前发布 digest 保护、dry-run、
# check-disk 退出码与 webhook 告警去重。
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1
fail=0
check() { # check <描述> <期望包含> <实际>
  if [[ "$3" == *"$2"* ]]; then echo "ok - $1"; else echo "FAIL - $1: expected [$2] in [$3]"; fail=1; fi
}
check_absent() {
  if [[ "$3" != *"$2"* ]]; then echo "ok - $1"; else echo "FAIL - $1: unexpected [$2] in [$3]"; fail=1; fi
}

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/config"

# 假 docker：admin 仓库 7 版（v7 最新 … v1 最旧），storefront 2 版。
# v2 被已停止容器引用，v1 的 digest 是当前发布记录 —— 两者都应受保护，
# 真正删除的只有 v3。删除动作记录到 $DOCKER_LOG。
cat > "$tmp/bin/docker" <<'STUB'
#!/usr/bin/env bash
case "$1 $2" in
  "ps -aq") echo "container-old" ;;
  "inspect --format") echo "sha256:idv2full" ;;
  "images --format")
    repo="ghcr.io/jinfenghua1990/alsvid-admin"
    for v in 7 6 5 4 3 2 1; do
      printf '%s|2027-01-0%s 00:00:00 +0000 UTC|idv%s|sha256:%064d\n' "$repo" "$v" "$v" "$v"
    done
    printf 'ghcr.io/jinfenghua1990/alsvid-storefront|2027-01-02 00:00:00 +0000 UTC|ids2|sha256:%064d\n' 102
    printf 'ghcr.io/jinfenghua1990/alsvid-storefront|2027-01-01 00:00:00 +0000 UTC|ids1|sha256:%064d\n' 101
    ;;
  "image rm") echo "rm $3" >> "$DOCKER_LOG" ;;
  "image prune") echo "prune $*" >> "$DOCKER_LOG" ;;
  *) echo "unexpected docker call: $*" >&2; exit 1 ;;
esac
STUB
chmod +x "$tmp/bin/docker"
# 当前发布 digest = v1 的 digest（%064d of 1）
printf 'image: ghcr.io/jinfenghua1990/alsvid-admin@sha256:%064d\n' 1 > "$tmp/config/release.yml"

export DOCKER_LOG="$tmp/docker.log"; : > "$DOCKER_LOG"
out="$(PATH="$tmp/bin:$PATH" ALSVID_RELEASE_DIR="$tmp/config" bash scripts/cx23/prune-images.sh)"
log="$(cat "$DOCKER_LOG")"
check "只删第 5 版（保留最近四版）" "alsvid-admin@sha256:$(printf '%064d' 3)" "$log"
check_absent "不删最近四版 v7" "$(printf '%064d' 7)" "$log"
check_absent "不删最近四版 v4" "$(printf '%064d' 4)" "$log"
check_absent "不删容器引用的 v2" "$(printf '%064d' 2)" "$log"
check_absent "不删当前发布 digest v1" "$(printf '%064d' 1)" "$log"
check_absent "storefront 只有两版不删" "alsvid-storefront@" "$log"
check "清 dangling" "prune" "$log"
check "汇总 removed=1" "removed=1" "$out"

: > "$DOCKER_LOG"
out="$(PATH="$tmp/bin:$PATH" ALSVID_RELEASE_DIR="$tmp/config" ALSVID_PRUNE_DRY_RUN=1 bash scripts/cx23/prune-images.sh)"
check "dry-run 只报告" "would remove:" "$out"
check_absent "dry-run 不真删" "rm " "$(cat "$DOCKER_LOG")"

# 假 df：用量由 FAKE_USED 控制；假 curl 记录告警。
cat > "$tmp/bin/df" <<'STUB'
#!/usr/bin/env bash
echo "Filesystem 1024-blocks Used Available Capacity Mounted on"
echo "/dev/sda1 100000000 90000000 10000000 ${FAKE_USED}% /"
STUB
cat > "$tmp/bin/curl" <<'STUB'
#!/usr/bin/env bash
echo "curl $*" >> "$CURL_LOG"
STUB
chmod +x "$tmp/bin/df" "$tmp/bin/curl"
export CURL_LOG="$tmp/curl.log"; : > "$CURL_LOG"
export ALSVID_DISK_ALERT_STATE="$tmp/alert.state"
export ALSVID_DISK_ALERT_WEBHOOK="https://example.invalid/hook"

FAKE_USED=50 PATH="$tmp/bin:$PATH" bash scripts/cx23/check-disk.sh >/dev/null; code=$?
check "50% 退出码 0" "0" "$code"
FAKE_USED=85 PATH="$tmp/bin:$PATH" bash scripts/cx23/check-disk.sh >/dev/null 2>&1; code=$?
check "85% 退出码 1（警告）" "1" "$code"
check "85% 发 webhook 告警" "warning" "$(cat "$CURL_LOG")"
FAKE_USED=85 PATH="$tmp/bin:$PATH" bash scripts/cx23/check-disk.sh >/dev/null 2>&1
check "同级别 6 小时内去重（仍只 1 条）" "1" "$(wc -l < "$CURL_LOG" | tr -d ' ')"
FAKE_USED=95 PATH="$tmp/bin:$PATH" bash scripts/cx23/check-disk.sh >/dev/null 2>&1; code=$?
check "95% 退出码 2（严重）" "2" "$code"
check "升级到严重立即再发" "critical" "$(cat "$CURL_LOG")"
check_absent "告警不泄露 webhook URL" "example.invalid" "$(cat "$CURL_LOG" | sed 's|https://example.invalid/hook||')"

# deploy-release.sh 必须内嵌部署后清理与拉取前守卫（受限命令自包含）。
deploy="$(cat scripts/cx23/deploy-release.sh)"
check "部署成功后自动清理" "cleanup_old_images \"\$admin\" \"\$storefront\" \"\$backup\" ||" "$deploy"
check "拉取前磁盘守卫" "aborting deploy before touching running services" "$deploy"
check "保留最近四版" "rank <= 4" "$deploy"

if (( fail )); then echo "disk tools test FAILED"; exit 1; fi
echo "disk tools test passed"
