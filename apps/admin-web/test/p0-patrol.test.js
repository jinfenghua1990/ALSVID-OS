import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = n => fs.readFileSync(path.join(root, 'src/pages', n), 'utf8');
const src = n => fs.readFileSync(path.join(root, 'src', n), 'utf8');

test('P0 备份无记录明示未接通，不冒充已备份', () => {
  const b = page('BackupCenterPage.jsx');
  assert.ok(b.includes('尚无任何备份记录'));
  assert.ok(b.includes('hasBackupRecord === false'));
  assert.ok(b.includes("count={overview ?"));
});
test('P0 未接通不像上线：连接状态区分已配置未验证/未接通', () => {
  const c = page('SystemConnectionsPage.jsx');
  assert.ok(c.includes('已配置 · 未验证连接'));
  assert.ok(c.includes('未配置 · 未接通'));
  assert.ok(c.includes("s === 'connected' ? 'on'"));
});
test('P0 发布误导：缓存未确认不判定已上线，发布/下架有确认', () => {
  const p = page('PublicationDialog.jsx');
  assert.ok(p.includes('不能判定已上线'));
  assert.ok(p.includes('不能判定已下线'));
  assert.ok((p.match(/window\.confirm/g) || []).length >= 3);
});
test('P0 财务口径：逾期敞口按天数、已核销加载不显0、无到期日明示', () => {
  const f = page('FinancePage.jsx');
  assert.ok(f.includes('应收逾期敞口（按逾期天数）'));
  assert.ok(!f.includes('低风险'));
  assert.ok(f.includes("aging?`${aging.closedCount"));
  assert.ok(f.includes('无到期日'));
  assert.ok(f.includes('onOpen={onOpen}'));
});
test('P0 深链接：hash 同步视图且可解析回写', () => {
  const a = src('App.jsx');
  assert.ok(a.includes('encodeViewHash'));
  assert.ok(a.includes('parseViewHash'));
  assert.ok(a.includes("addEventListener('hashchange'"));
  assert.ok(a.includes('hashInitial?.view'));
});
test('客服回复草稿按会话隔离，AI草稿覆盖有确认', () => {
  const s = page('SupportDeskPage.jsx');
  assert.ok(s.includes('replyDrafts[selectedId]'));
  assert.ok(s.includes('AI 草稿会覆盖'));
});
test('改价部分成功合并基线，财务异常去处理有真实onOpen', () => {
  assert.ok(page('ProductPriceDialog.jsx').includes('mergeDone(done)'));
  assert.ok(page('FinanceReports.jsx').includes('onOpen={onOpen}'));
  assert.ok(!page('FinanceReports.jsx').includes('onOpen={() => {}}'));
});
test('移动端表格可横滚、默认日期用本地日、毛利同SKU配对', () => {
  assert.ok(src('admin-design.css').includes('.app .table, .app .master-table { display: block; overflow-x: auto'));
  assert.ok(src('format.js').includes('todayIso = () => todayLocal()'));
  const l = page('ListPage.jsx');
  assert.ok(l.includes('marginSku'));
  assert.ok(l.includes('FX_CNY[currency] == null ? null'));
});
test('价格配置保存入口常驻且改动后同步提示失效', () => {
  const s = page('ShopPricingPage.jsx');
  assert.ok(!s.includes("tab !== 'price' && <button"));
  assert.ok(s.includes('尚未同步到云端'));
});
