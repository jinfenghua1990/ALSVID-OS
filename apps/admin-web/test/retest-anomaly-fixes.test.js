import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const app = read('../src/App.jsx');
const workbench = read('../src/pages/WorkbenchPage.jsx');
const orders = read('../src/pages/UnifiedOrdersPage.jsx');
const tech = read('../src/pages/TechSupportPage.jsx');

test('全局搜索有加载/失败/无结果三态，不再空白', () => {
  assert.match(app, /搜索中…/);
  assert.match(app, /搜索失败：\{searchError\}/);
  assert.match(app, /未找到与「\{q\.trim\(\)\}」匹配/);
});

test('页签复用：产品编辑页按 id 区分、复用时写回最新参数', () => {
  assert.match(app, /view\.type === 'editor'.*产品详情 · /s);
  assert.match(app, /item\.view\?\.type === 'editor'/);
  assert.match(app, /focusSku: sku\?\.sku \|\| '', name:/);
});

test('经营总控空状态：总览加载/失败、回访与产品资产空态', () => {
  assert.match(workbench, /加载订单总览…/);
  assert.match(workbench, /订单总览读取失败/);
  assert.match(workbench, /暂无待回访客户/);
  assert.match(workbench, /暂无产品/);
});

test('订单台标题有分隔符', () => {
  assert.match(orders, /AI 辅助审核<span aria-hidden="true"> · <\/span>/);
  assert.match(orders, /chain\?\.statuses\?\.length \? <><span aria-hidden="true"> · <\/span>/);
});

test('技术支持：保存校验就地报错、售后域默认入口', () => {
  assert.match(tech, /说明书\/下载必须填写链接/);
  assert.match(tech, /FAQ\/故障诊断必须填写内容/);
  assert.match(tech, /formError/);
  assert.match(tech, /e\.model === modelFilter/); // 车型精确筛选
  assert.match(app, /key === 'service'\) setView\(\{ type: 'tech-support' \}\)/);
});
