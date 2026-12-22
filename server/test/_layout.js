// 兼容两种目录布局：
// - 本地工作区：server/test 的上级是工作区根，前端在 client/、storefront/
// - 云端 monorepo：apps/admin-api/test 的上级是 apps/，前端在 admin-web/、storefront/
const fs = require('node:fs');
const path = require('node:path');

function workspaceRoot() {
  const parent = path.resolve(__dirname, '..', '..');
  return fs.existsSync(path.join(parent, 'apps', 'admin-api')) ? path.join(parent, 'apps') : parent;
}

function appDir(name) {
  const root = workspaceRoot();
  const map = { client: 'admin-web', storefront: 'storefront' };
  const mapped = map[name] || name;
  const candidates = [path.join(root, mapped), path.join(root, name)];
  for (const dir of candidates) if (fs.existsSync(dir)) return dir;
  return candidates[0];
}

function readApp(name, ...parts) {
  return fs.readFileSync(path.join(appDir(name), ...parts), 'utf8');
}

module.exports = { workspaceRoot, appDir, readApp };
