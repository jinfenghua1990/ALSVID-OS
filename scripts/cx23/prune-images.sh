#!/usr/bin/env bash
# 清理旧版 ALSVID 镜像，避免 CX23 磁盘被历次部署的镜像层撑满。
#
# 背景：部署按 digest 拉取新镜像，旧版镜像带 repository/digest 引用，
# 不是 dangling，旧版脚本的 `docker image prune --filter until=168h`
# 永远删不掉它们；每天发布一次也会单调累积到磁盘满（数据库先受害）。
#
# 策略（每个仓库独立计算）：
# - 保留最近 ALSVID_IMAGE_KEEP 版（默认 4：当前版 + 3 个回滚版）；
# - 任何容器（运行中或已停止）引用的镜像永不删；
# - release.yml / release.state 记录的当前发布 digest 永不删；
# - 其余旧版用 `docker image rm`（不用 -f）删除，Docker 自身再兜底拦截
#   仍被引用的镜像；单个删除失败只告警不中断，磁盘告警会继续暴露问题；
# - 最后清 dangling 镜像（默认只清 24h 前的，避免误删刚拉取未启动的层）。
#
# ALSVID_PRUNE_DRY_RUN=1 只打印将删除的镜像，不实际删除。
# deploy-release.sh 内嵌同一策略（受限命令自包含，不依赖宿主机脚本同步），
# 修改保留策略时两处一起改。
set -uo pipefail

keep="${ALSVID_IMAGE_KEEP:-4}"
dry_run="${ALSVID_PRUNE_DRY_RUN:-0}"
release_dir="${ALSVID_RELEASE_DIR:-/opt/alsvid/config}"
dangling_until="${ALSVID_PRUNE_DANGLING_UNTIL:-24h}"
repos="${ALSVID_IMAGE_REPOS:-ghcr.io/jinfenghua1990/alsvid-admin ghcr.io/jinfenghua1990/alsvid-storefront ghcr.io/jinfenghua1990/alsvid-backup}"

[[ "$keep" =~ ^[0-9]+$ ]] && (( keep >= 1 )) || { echo 'ERROR: ALSVID_IMAGE_KEEP must be a positive integer' >&2; exit 1; }
command -v docker >/dev/null || { echo 'Docker CLI is required' >&2; exit 1; }

# 容器引用的镜像 ID（完整 sha256:...），含已停止容器（回滚候选）。
in_use="$(docker ps -aq 2>/dev/null | while read -r cid; do
  [[ -n "$cid" ]] && docker inspect --format '{{.Image}}' "$cid" 2>/dev/null
done)"

# 当前发布记录的 digest（裸 64 位十六进制）。
protected_digests=""
for f in "$release_dir/release.yml" "$release_dir/release.state"; do
  [[ -r "$f" ]] && protected_digests+=" $(grep -Eo '[0-9a-f]{64}' "$f" 2>/dev/null | tr '\n' ' ')"
done

removed=0
failed=0
for repo in $repos; do
  # 按创建时间倒序，同一镜像 ID 只算一版（多 tag/digest 引用不重复计数）。
  listing="$(docker images --format '{{.Repository}}|{{.CreatedAt}}|{{.ID}}|{{.Digest}}' 2>/dev/null \
    | awk -F'|' -v repo="$repo" '$1 == repo' | sort -t'|' -k2 -r)"
  [[ -n "$listing" ]] || continue
  seen_ids=" "
  rank=0
  while IFS='|' read -r _repo _created id digest; do
    [[ -n "$id" ]] || continue
    case "$seen_ids" in *" $id "*) continue ;; esac
    seen_ids+="$id "
    rank=$((rank + 1))
    (( rank <= keep )) && continue
    # 保护：容器引用（ID 可能是短 ID，与完整 ID 前缀匹配）。
    skip=0
    while read -r used; do
      [[ -n "$used" ]] || continue
      case "$used" in *"$id"*) skip=1 ;; esac
      case "$id" in *"${used#sha256:}"*) skip=1 ;; esac
    done <<< "$in_use"
    # 保护：当前发布 digest。
    bare_digest="${digest#sha256:}"
    if [[ -n "$bare_digest" && "$bare_digest" != "<none>" ]]; then
      case " $protected_digests " in *" $bare_digest "*) skip=1 ;; esac
    fi
    if (( skip )); then
      echo "keep (in use / current release): $repo $id"
      continue
    fi
    ref="$id"
    [[ -n "$bare_digest" && "$bare_digest" != "<none>" ]] && ref="$repo@sha256:$bare_digest"
    if [[ "$dry_run" == "1" ]]; then
      echo "would remove: $ref"
      removed=$((removed + 1))
    elif docker image rm "$ref" >/dev/null 2>&1 || docker image rm "$id" >/dev/null 2>&1; then
      echo "removed: $ref"
      removed=$((removed + 1))
    else
      echo "WARNING: could not remove $ref (still referenced?)" >&2
      failed=$((failed + 1))
    fi
  done <<< "$listing"
done

if [[ "$dry_run" == "1" ]]; then
  echo "would prune dangling images older than $dangling_until"
else
  docker image prune --force --filter "until=$dangling_until" >/dev/null 2>&1 \
    || echo 'WARNING: dangling image prune failed' >&2
fi

echo "image cleanup done: removed=$removed failed=$failed keep=$keep per repository"
exit 0
