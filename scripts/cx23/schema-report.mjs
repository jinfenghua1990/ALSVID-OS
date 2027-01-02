import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const paths = ['apps/admin-api/migrations', 'apps/admin-api/schema.sql'];
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 });
const migration = /^apps\/admin-api\/migrations\/(\d+)_[a-z0-9_]+\.sql$/;

export function snapshot(ref) {
  const sha = git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}').toString().trim();
  // This exact byte stream also feeds sha256sum in cx23-publish-images.yml.
  const tree = git('ls-tree', '-r', sha, '--', ...paths);
  const entries = git('ls-tree', '-rz', sha, '--', ...paths).toString().split('\0').filter(Boolean);
  const files = new Map(entries.map(row => {
    const split = row.indexOf('\t');
    return [row.slice(split + 1), row.slice(0, split)];
  }));
  if (!files.size) throw Error('No schema files in ' + sha);
  return { sha, files, digest: createHash('sha256').update(tree).digest('hex') };
}

export function compare(before, after) {
  const records = [];
  const numbers = new Map();
  for (const name of after.files.keys()) {
    const id = migration.exec(name)?.[1];
    if (id) numbers.set(id, (numbers.get(id) || 0) + 1);
  }
  for (const name of [...new Set([...before.files.keys(), ...after.files.keys()])].sort()) {
    if (before.files.get(name) === after.files.get(name)) continue;
    const added = !before.files.has(name);
    const action = added ? '新增' : after.files.has(name) ? '修改' : '删除';
    const id = migration.exec(name)?.[1];
    let note = '参与发布摘要，非独立迁移';
    if (id) {
      note = !added ? '核对历史迁移记录，避免改写已执行文件'
        : numbers.get(id) > 1 ? '迁移编号重复，请核对并行分支' : '核对迁移顺序及新旧库兼容';
    }
    records.push({ action, name, note });
  }
  return records;
}

function section(title, ref, current) {
  if (!ref || /^0+$/.test(ref)) return ['### ' + title, '无可用基线，无法判断结构差异。'];
  let before;
  try { before = snapshot(ref); }
  catch { return ['### ' + title, '基线不可读，无法判断结构差异。请检查提交和本地历史。']; }
  const rows = compare(before, current);
  const lines = ['### ' + title, '参考提交  `' + before.sha + '`  ', '参考摘要  `' + before.digest + '`', ''];
  if (before.digest === current.digest) return [...lines, '发布摘要一致。'];
  lines.push('**发布摘要已变化。** 请在部署前核对迁移记录和 CX23 已批准摘要。', '',
    '| 操作 | 文件 | 核对项 |', '| --- | --- | --- |');
  for (const {action, name, note} of rows) {
    const safe = name.replace(/[^a-zA-Z0-9_./-]/g, c => encodeURIComponent(c));
    lines.push('| ' + action + ' | `' + safe + '` | ' + note + ' |');
  }
  return lines;
}

export function report(target, base, release) {
  const current = snapshot(target);
  return ['## CX23 数据库结构检查', '', '检查提交  `' + current.sha + '`  ',
    '发布摘要  `' + current.digest + '`', '',
    ...section('本次代码变更', base, current), '',
    ...section('与最近成功的发布工作流比较', release, current), '',
    '仅比较 Git 文件。成功工作流可能跳过部署，生产数据库执行状态和宿主机审批状态需另行核实。', ''].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [base, release, target = 'HEAD'] = process.argv.slice(2);
  process.stdout.write(report(target, base, release));
}
