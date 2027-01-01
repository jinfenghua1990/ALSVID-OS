#!/usr/bin/env bash
# This script is installed as the forced command for the CX23 publishing key.
set -euo pipefail
umask 077
cd /opt/alsvid/config
exec 9>release.lock
flock -w 240 9

read -r -t 10 commit schema admin storefront backup extra
if [[ -n "$extra" || ! "$commit" =~ ^[0-9a-f]{40}$ ]]; then
  echo 'Invalid release commit.' >&2
  exit 1
fi
for value in "$schema" "$admin" "$storefront" "$backup"; do
  [[ "$value" =~ ^[0-9a-f]{64}$ ]] || exit 1
done
if [[ "$schema" != "$(cat approved-schema.sha256)" ]]; then
  echo 'Release contains unapproved database schema changes.' >&2
  exit 1
fi

# GitHub supplies bootstrap credentials on stdin over the restricted SSH connection.
read -r -t 10 runtime
if [[ ! -s release.yml ]]; then
  python3 - 3<<< "$runtime" <<'PY_RUNTIME'
import json
import os
from pathlib import Path
import re
import secrets
from urllib.parse import quote

with os.fdopen(3) as incoming:
    values = json.load(incoming)
for key, value in values.items():
    if not value or any(ord(char) < 32 or ord(char) == 127 for char in value):
        raise SystemExit(f"Missing or invalid production secret: {key}")

endpoint = values["CX23_R2_ENDPOINT"].rstrip("/")
bucket = values["CX23_R2_BUCKET"]
if not re.fullmatch(r"https://[a-f0-9]{32}(?:\.[a-z0-9-]+)?\.r2\.cloudflarestorage\.com", endpoint):
    raise SystemExit("Invalid production R2 endpoint.")
if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]", bucket):
    raise SystemExit("Invalid production R2 bucket.")

token = secrets.token_hex(32)
password = quote(values["CX23_DB_APP_PASSWORD"], safe="")
admin = {
    "DATABASE_URL": f"postgresql://alsvid_app:{password}@1Panel-postgresql-0kwS:5432/alsvid_prod",
    "OBJECT_STORAGE_ENDPOINT": endpoint,
    "OBJECT_STORAGE_BUCKET": bucket,
    "OBJECT_STORAGE_REGION": "auto",
    "OBJECT_STORAGE_ACCESS_KEY": values["CX23_R2_ACCESS_KEY_ID"],
    "OBJECT_STORAGE_SECRET_KEY": values["CX23_R2_SECRET_ACCESS_KEY"],
    "ALSVID_PREVIEW_SECRET": secrets.token_hex(32),
    "ALSVID_REVALIDATE_TOKEN": token,
}
root = Path("/opt/alsvid/secrets")
for name, settings in (("admin.env", admin), ("storefront.env", {"ALSVID_REVALIDATE_TOKEN": token})):
    pending = root / f"{name}.release"
    pending.write_text("".join(f"{key}={value}\n" for key, value in settings.items()))
    pending.replace(root / name)
PY_RUNTIME
fi
candidate=$(mktemp .release.XXXXXX.yml)
admin_env=/opt/alsvid/secrets/admin.env
env_backup=''
rollback_env() {
  if [[ -n "$env_backup" && -f "$env_backup" ]]; then
    mv -f "$env_backup" "$admin_env"
    env_backup=''
  fi
}
cleanup() {
  rollback_env
  rm -f "$candidate"
}
trap cleanup EXIT
cat > "$candidate" <<YAML
services:
  admin:
    image: ghcr.io/jinfenghua1990/alsvid-admin@sha256:$admin
  storefront:
    image: ghcr.io/jinfenghua1990/alsvid-storefront@sha256:$storefront
YAML

compose=(docker compose -f compose.yml)
next=("${compose[@]}" -f "$candidate")
"${next[@]}" config --quiet

# --- 磁盘防满（与 scripts/cx23/prune-images.sh 同策略，受限命令自包含）---
# 旧版镜像带 digest 引用、不是 dangling，不清理会单调累积到磁盘满，
# 数据库先受害。策略：每仓库保留最近 4 版（当前 + 3 回滚），容器引用与
# 本次/当前发布 digest 永不删，其余 docker image rm（不用 -f）。
# 清理失败只告警，绝不让已成功的部署因此失败。
disk_used_percent() {
  df -Pk / | awk 'NR==2 {gsub(/%/, "", $5); print $5}'
}
cleanup_old_images() {
  local protected=" $* "
  local in_use repo listing seen rank id digest bare skip used ref
  in_use="$(docker ps -aq 2>/dev/null | while read -r cid; do
    [[ -n "$cid" ]] && docker inspect --format '{{.Image}}' "$cid" 2>/dev/null
  done)" || in_use=''
  for f in release.yml release.state; do
    [[ -r "$f" ]] && protected+=" $(grep -Eo '[0-9a-f]{64}' "$f" 2>/dev/null | tr '\n' ' ') "
  done
  for repo in ghcr.io/jinfenghua1990/alsvid-admin \
              ghcr.io/jinfenghua1990/alsvid-storefront \
              ghcr.io/jinfenghua1990/alsvid-backup; do
    listing="$(docker images --format '{{.Repository}}|{{.CreatedAt}}|{{.ID}}|{{.Digest}}' 2>/dev/null \
      | awk -F'|' -v repo="$repo" '$1 == repo' | sort -t'|' -k2 -r)" || continue
    [[ -n "$listing" ]] || continue
    seen=' '; rank=0
    while IFS='|' read -r _repo _created id digest; do
      [[ -n "$id" ]] || continue
      case "$seen" in *" $id "*) continue ;; esac
      seen+="$id "; rank=$((rank + 1))
      (( rank <= 4 )) && continue
      skip=0
      while read -r used; do
        [[ -n "$used" ]] || continue
        case "$used" in *"$id"*) skip=1 ;; esac
      done <<< "$in_use"
      bare="${digest#sha256:}"
      if [[ -n "$bare" && "$bare" != '<none>' ]]; then
        case "$protected" in *" $bare "*) skip=1 ;; esac
      fi
      (( skip )) && continue
      ref="$id"
      [[ -n "$bare" && "$bare" != '<none>' ]] && ref="$repo@sha256:$bare"
      if docker image rm "$ref" >/dev/null 2>&1 || docker image rm "$id" >/dev/null 2>&1; then
        echo "Removed old image: $ref"
      else
        echo "WARNING: could not remove old image $ref" >&2
      fi
    done <<< "$listing"
  done
  docker image prune --force --filter 'until=24h' >/dev/null 2>&1 || true
  return 0
}

# 拉取前守卫：磁盘 >=90% 先清理旧镜像腾地方；清理后仍 >=98% 则在动
# 运行中服务之前中止本次部署（旧版继续运行），避免拉取把磁盘写满拖死数据库。
used_before="$(disk_used_percent)"
if [[ "$used_before" =~ ^[0-9]+$ ]] && (( used_before >= 90 )); then
  echo "WARNING: disk usage ${used_before}% before pull; cleaning old images first." >&2
  cleanup_old_images "$admin" "$storefront" "$backup" || true
  used_before="$(disk_used_percent)"
  if [[ "$used_before" =~ ^[0-9]+$ ]] && (( used_before >= 98 )); then
    echo "ERROR: disk usage ${used_before}% after cleanup; aborting deploy before touching running services. Free disk space on CX23, then redeploy." >&2
    exit 1
  fi
fi

"${next[@]}" pull --policy missing admin storefront

# Existing installations retain all unrelated runtime settings. A missing new
# field means an older publishing workflow is still in use; do not change mail.
mail_requested=$(python3 -c 'import json,sys; print(int(bool(json.load(sys.stdin).get("CX23_RESEND_API_KEY"))))' <<< "$runtime")
if [[ "$mail_requested" == 1 ]]; then
  env_backup=$(mktemp /opt/alsvid/secrets/.admin.env.previous.XXXXXX)
  if ! cp -p "$admin_env" "$env_backup"; then
    rm -f "$env_backup"
    env_backup=''
    exit 1
  fi
  python3 - 3<<< "$runtime" <<'PY_MAIL'
import json
import os
from pathlib import Path
import re
import secrets
import tempfile

with os.fdopen(3) as incoming:
    key = json.load(incoming)["CX23_RESEND_API_KEY"]
if not isinstance(key, str) or not re.fullmatch(r"re_[A-Za-z0-9_-]+", key):
    raise SystemExit("Invalid Resend sending key format.")

path = Path("/opt/alsvid/secrets/admin.env")
lines = path.read_text().splitlines()
settings = {}
for line in lines:
    name, sep, value = line.partition("=")
    if sep and name in {"RESEND_API_KEY", "ALSVID_MAIL_FROM", "ALSVID_REGISTRATION_SECRET", "ALSVID_CONSUMER_REGISTRATION"}:
        if name in settings:
            raise SystemExit("Duplicate mail setting; resolve before release.")
        settings[name] = value
signing_secret = settings.get("ALSVID_REGISTRATION_SECRET") or secrets.token_hex(32)
if len(signing_secret) < 32 or any(ord(c) < 32 or ord(c) == 127 for c in signing_secret):
    raise SystemExit("Existing registration secret needs operator review.")
updates = {
    "RESEND_API_KEY": key,
    "ALSVID_MAIL_FROM": "noreply@alsvidbike.com",
    "ALSVID_REGISTRATION_SECRET": signing_secret,
    "ALSVID_CONSUMER_REGISTRATION": "1",
}
retained = [line for line in lines if line.partition("=")[0] not in updates]
fd, pending = tempfile.mkstemp(prefix=".admin.env.mail.", dir=path.parent)
try:
    with os.fdopen(fd, "w") as out:
        out.write("\n".join(retained + [f"{k}={v}" for k, v in updates.items()]) + "\n")
        out.flush()
        os.fsync(out.fileno())
    os.replace(pending, path)
finally:
    if os.path.exists(pending):
        os.unlink(pending)
PY_MAIL
fi
unset runtime

if ! "${next[@]}" up -d --wait --wait-timeout 150 admin storefront gateway ||
   ! timeout 30 "${next[@]}" exec -T admin node -e '
    fetch("http://127.0.0.1:8089/api/health")
      .then(async response => {
        const health = await response.json();
        if (!response.ok || health.service !== "alsvid-v2" ||
            health.storage !== "postgres" || !health.objectStorageConfigured) throw Error();
        // 数据库连接不可用时降级放行：官网静态兜底先恢复 200，body 已如实标
        // ok:false/degraded。迁移未完成/未配置仍拦截，避免新代码配旧 schema 上线。
        if (health.database === "unavailable") {
          console.error("WARNING: database unavailable; deploying degraded (storefront static fallback). Fix CX23 PostgreSQL, then check /api/health/ready.");
        } else if (health.database !== "connected") throw Error();
        await require("./object-storage").createObjectStorage().check();
      }).catch(() => {
        console.error("Production database or R2 health check failed.");
        process.exit(1);
      });
  ' ||
   { [[ "$mail_requested" == 1 ]] &&
     ! timeout 15 "${next[@]}" exec -T admin node -e '
       if (!require("./consumer-registration").config()) {
         console.error("Production registration mail is not configured.");
         process.exit(1);
       }
     '; } ||
   ! curl -fsS --max-time 10 -o /dev/null -H 'Host: www.alsvidbike.com' http://127.0.0.1:18088/robots.txt ||
   ! curl -fsS --max-time 10 -o /dev/null -H 'Host: admin.alsvidbike.com' http://127.0.0.1:18088/api/health; then
  rollback_env
  if [[ -s release.yml ]]; then
    # 回滚版若因数据库等外部故障同样不健康，也要把 storefront/gateway 拉起来：
    # 官网有静态兜底，整站 502 比降级展示更糟。--wait 失败不阻断已启动的容器。
    "${compose[@]}" -f release.yml up -d --wait --wait-timeout 150 admin storefront gateway || \
      "${compose[@]}" -f release.yml up -d --no-deps storefront gateway || true
  else
    "${next[@]}" stop gateway storefront admin
  fi
  echo 'CX23 release failed its health check.' >&2
  exit 1
fi
mv "$candidate" release.yml
if [[ -n "$env_backup" ]]; then
  rm -f "$env_backup"
  env_backup=''
fi
printf '%s %s %s %s\n' "$commit" "$admin" "$storefront" "$backup" > release.state.tmp
mv release.state.tmp release.state
printf 'CX23 release healthy: %s\n' "$commit"

# 部署成功后自动清理旧镜像（保留最近四版）。清理在发布记录落盘之后，
# 当前版 digest 已受保护；失败只告警，不回滚已健康的发布。
cleanup_old_images "$admin" "$storefront" "$backup" || \
  echo 'WARNING: post-deploy image cleanup failed; check disk usage.' >&2
used_after="$(disk_used_percent)"
if [[ "$used_after" =~ ^[0-9]+$ ]] && (( used_after >= 90 )); then
  echo "WARNING: disk usage ${used_after}% after deploy and cleanup (critical). Investigate CX23 disk before it fills." >&2
elif [[ "$used_after" =~ ^[0-9]+$ ]] && (( used_after >= 80 )); then
  echo "WARNING: disk usage ${used_after}% after deploy and cleanup." >&2
fi
