#!/usr/bin/env bash
# Compare two metadata-only JSONL manifests without treating empty output as success.
set -Eeuo pipefail
if [[ $# != 2 || ! -f "$1" || ! -f "$2" ]]; then
  echo 'Usage: compare-snapshot-manifests.sh SOURCE.jsonl TARGET.jsonl' >&2
  exit 2
fi

umask 077
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT
python3 - "$1" "$2" <<'PY'
import json
import pathlib
import sys

for path, expected_side in zip(map(pathlib.Path, sys.argv[1:]), ('source', 'target')):
    if path.stat().st_size == 0:
        raise SystemExit(f'{path}: manifest is empty')
    seen_lines = set()
    database_records = 0
    migration_markers = 0
    rls_tables_skipped = 0
    migration_table_exists = None
    manifest_sides = []
    with path.open(encoding='utf-8') as manifest:
        for line_number, line in enumerate(manifest, 1):
            if line in seen_lines:
                raise SystemExit(f'{path}:{line_number}: duplicate manifest record')
            seen_lines.add(line)
            try:
                item = json.loads(line)
            except json.JSONDecodeError as exc:
                raise SystemExit(f'{path}:{line_number}: invalid JSON: {exc.msg}')
            if not isinstance(item, dict) or not isinstance(item.get('kind'), str):
                raise SystemExit(f'{path}:{line_number}: expected a JSON object with a kind field')
            if item['kind'] == 'database':
                database_records += 1
            if item['kind'] == 'manifest':
                manifest_sides.append(item.get('side'))
            if item['kind'] == 'migration_table':
                migration_markers += 1
                migration_table_exists = item.get('exists')
            if item['kind'] == 'table_rows_skipped':
                rls_tables_skipped += 1
    if manifest_sides != [expected_side]:
        raise SystemExit(f'{path}: expected exactly one {expected_side} manifest identity record')
    if database_records != 1:
        raise SystemExit(f'{path}: expected exactly one database metadata record')
    if migration_markers != 1:
        raise SystemExit(f'{path}: expected exactly one migration-table marker')
    if migration_table_exists is not True:
        raise SystemExit(f'{path}: alsvid_v2.schema_migrations must exist before comparison')
    if rls_tables_skipped:
        raise SystemExit(f'{path}: {rls_tables_skipped} RLS table row counts need a separately authorized verification')
PY

LC_ALL=C sort "$1" > "$tmp_dir/source.sorted.jsonl"
LC_ALL=C sort "$2" > "$tmp_dir/target.sorted.jsonl"
if ! diff -u "$tmp_dir/source.sorted.jsonl" "$tmp_dir/target.sorted.jsonl"; then
  echo 'Snapshot manifests differ; review all differences before proceeding.' >&2
  exit 1
fi
printf 'PASS: source and target snapshot manifests match. This does not validate R2 objects or application behavior.\n'
