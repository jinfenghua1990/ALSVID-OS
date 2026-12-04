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
unset runtime

candidate=$(mktemp .release.XXXXXX.yml)
trap 'rm -f "$candidate"' EXIT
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
"${next[@]}" pull --policy missing admin storefront

if ! "${next[@]}" up -d --wait --wait-timeout 150 admin storefront gateway ||
   ! timeout 30 "${next[@]}" exec -T admin node -e '
    fetch("http://127.0.0.1:8089/api/health")
      .then(async response => {
        const health = await response.json();
        if (!response.ok || health.service !== "alsvid-v2" ||
            health.storage !== "postgres" || !health.objectStorageConfigured) throw Error();
        await require("./object-storage").createObjectStorage().check();
      }).catch(() => {
        console.error("Production database or R2 health check failed.");
        process.exit(1);
      });
  ' ||
   ! curl -fsS --max-time 10 -o /dev/null -H 'Host: www.alsvidbike.com' http://127.0.0.1:18088/robots.txt ||
   ! curl -fsS --max-time 10 -o /dev/null -H 'Host: admin.alsvidbike.com' http://127.0.0.1:18088/api/health; then
  if [[ -s release.yml ]]; then
    "${compose[@]}" -f release.yml up -d --wait --wait-timeout 150 admin storefront gateway
  else
    "${next[@]}" stop gateway storefront admin
  fi
  echo 'CX23 release failed its health check.' >&2
  exit 1
fi
mv "$candidate" release.yml
printf '%s %s %s %s\n' "$commit" "$admin" "$storefront" "$backup" > release.state.tmp
mv release.state.tmp release.state
printf 'CX23 release healthy: %s\n' "$commit"
