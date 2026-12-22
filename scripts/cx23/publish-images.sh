#!/usr/bin/env bash
# Manually build and publish immutable linux/amd64 images to the existing GAR repository.
set -Eeuo pipefail
: "${GCP_PROJECT_ID:?Set the existing Google Cloud project ID}"
: "${GCP_REGION:?Set the existing Artifact Registry region}"
: "${ALSVID_IMAGE_TAG:?Set a unique reviewable image tag}"
GAR_REPOSITORY=${GAR_REPOSITORY:-alsvid}

[[ "$GCP_PROJECT_ID" =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ ]] || { echo 'Invalid GCP project ID' >&2; exit 1; }
[[ "$GCP_REGION" =~ ^[a-z0-9]+-[a-z0-9-]+[0-9]+$ ]] || { echo 'Invalid GCP region' >&2; exit 1; }
[[ "$GAR_REPOSITORY" =~ ^[a-z][a-z0-9-]{0,62}$ ]] || { echo 'Invalid Artifact Registry repository name' >&2; exit 1; }
[[ "$ALSVID_IMAGE_TAG" =~ ^[a-zA-Z0-9_.-]+$ ]] || { echo 'Invalid image tag' >&2; exit 1; }
for tool in docker gcloud node; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }; done
docker buildx version >/dev/null
gcloud auth list --filter=status:ACTIVE --format='value(account)' | grep -q . || { echo 'Authenticate gcloud before publishing' >&2; exit 1; }

registry_host="${GCP_REGION}-docker.pkg.dev"
gcloud artifacts repositories describe "$GAR_REPOSITORY" \
  --project "$GCP_PROJECT_ID" --location "$GCP_REGION" >/dev/null

root=$(cd "$(dirname "$0")/../.." && pwd)
umask 077
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT
gcloud auth configure-docker "$registry_host" --quiet >/dev/null

publish_image() {
  local name="$1" dockerfile="$2" metadata="$tmp_dir/$1.json" digest key
  case "$name" in
    alsvid-admin) key=ADMIN ;;
    alsvid-storefront) key=STOREFRONT ;;
    alsvid-backup) key=BACKUP ;;
    *) echo 'Unknown ALSVID image name' >&2; return 1 ;;
  esac
  local image="${registry_host}/${GCP_PROJECT_ID}/${GAR_REPOSITORY}/${name}:${ALSVID_IMAGE_TAG}"
  docker buildx build --platform linux/amd64 --push --metadata-file "$metadata" \
    --tag "$image" -f "$root/$dockerfile" "$root"
  digest=$(node - "$metadata" <<'NODE'
const fs = require('node:fs');
const metadata = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const digest = metadata['containerimage.digest'];
if (!/^sha256:[a-f0-9]{64}$/.test(String(digest || ''))) process.exit(1);
process.stdout.write(digest);
NODE
  )
  printf 'ALSVID_%s_IMAGE=%s@%s\n' "$key" "${image%:*}" "$digest"
}

publish_image alsvid-admin infra/docker/Dockerfile.v2-api
publish_image alsvid-storefront infra/docker/Dockerfile.v2-storefront
publish_image alsvid-backup infra/docker/Dockerfile.cx23-backup
