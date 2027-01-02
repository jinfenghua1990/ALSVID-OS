import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { compare, snapshot, report } from './schema-report.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const tree = (...names) => ({ files: new Map(names.map(path => ['apps/admin-api/migrations/' + path, 'blob'])) });

test('digest matches the release workflow byte stream, independently of checkout line endings', () => {
  const raw = execFileSync('git', ['ls-tree','-r','HEAD','--','apps/admin-api/migrations','apps/admin-api/schema.sql'], {cwd:root});
  assert.equal(snapshot('HEAD').digest, createHash('sha256').update(raw).digest('hex'));
  assert.ok(snapshot('HEAD').files.has('apps/admin-api/schema.sql'));
});

test('flag only newly conflicting numbers, including concurrent additions; do not require contiguous IDs', () => {
  const base = tree('138_a.sql','138_b.sql','202_example.sql');
  const head = tree('138_a.sql','138_b.sql','202_example.sql','204_shipping.sql','204_other.sql','206_later.sql');
  const rows = compare(base, head);
  assert.equal(rows.length, 3);
  assert.match(rows[0].note, /重复/);
  assert.match(rows[1].note, /重复/);
  assert.doesNotMatch(rows[2].note, /重复/);
});

test('separate historical SQL edits and removals from non-SQL release inputs', () => {
  const base = tree('001_edit.sql','002_removed.sql');
  const head = tree('001_edit.sql','data/legal-pages.json');
  head.files.set('apps/admin-api/migrations/001_edit.sql','changed');
  const rows = compare(base, head);
  assert.deepEqual(rows.map(row=>row.action), ['修改','删除','新增']);
  assert.match(rows[0].note, /历史迁移/);
  assert.match(rows[2].note, /非独立迁移/);
});

test('a missing release baseline never implies approval even when the PR has no changes', () => {
  const output = report('HEAD','HEAD','');
  assert.match(output, /发布摘要一致/);
  assert.match(output, /无可用基线/);
  assert.match(output, /另行核实/);
});
