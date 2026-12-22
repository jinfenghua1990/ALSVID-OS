#!/usr/bin/env bash
# Provision the agreed 2 GiB emergency swap on CX23. Run only on the target host.
set -Eeuo pipefail
[[ "$(id -u)" == 0 ]] || { echo 'Run as root' >&2; exit 1; }
command -v fallocate >/dev/null || { echo 'fallocate is required' >&2; exit 1; }
command -v mkswap >/dev/null || { echo 'mkswap is required' >&2; exit 1; }
command -v swapon >/dev/null || { echo 'swapon is required' >&2; exit 1; }

target_kib=$((2 * 1024 * 1024))
minimum_kib=$((target_kib - 64))
current_kib=$(awk 'NR > 1 { total += $3 } END { print total + 0 }' /proc/swaps)
if (( current_kib >= minimum_kib )); then
  echo 'At least 2 GiB of swap is already active.'
  exit 0
fi
if (( current_kib > 0 )); then
  echo 'Existing swap is below 2 GiB; refusing to alter host swap automatically.' >&2
  exit 1
fi
if [[ -e /swapfile ]]; then
  echo '/swapfile already exists but is not active; inspect it manually before continuing.' >&2
  exit 1
fi

fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
if ! grep -qE '^/swapfile[[:space:]]' /etc/fstab; then
  printf '/swapfile none swap sw 0 0\n' >> /etc/fstab
fi
cat > /etc/sysctl.d/99-alsvid-swap.conf <<'EOF'
vm.swappiness=10
EOF
sysctl -p /etc/sysctl.d/99-alsvid-swap.conf
swapon --show
current_kib=$(awk 'NR > 1 { total += $3 } END { print total + 0 }' /proc/swaps)
(( current_kib >= minimum_kib )) || { echo 'Active swap is smaller than the configured 2 GiB target.' >&2; exit 1; }
