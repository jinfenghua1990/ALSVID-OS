import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEEP_PARAMS, DEEP_PARAM_GROUPS, paramCompleteness } from '../src/master-data-params.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('deep param list covers torque, folded size, weight and packaging, with no values', () => {
  const codes = DEEP_PARAMS.map(p => p.code);
  for (const code of ['max_torque', 'folded_size', 'weight_chain', 'package_size', 'package_weight', 'wheelbase', 'motor_brand']) {
    assert.ok(codes.includes(code), code);
  }
  assert.equal(new Set(codes).size, codes.length);
  const empty = paramCompleteness({});
  assert.equal(empty.filled, 0);
  assert.equal(paramCompleteness({ max_torque: '0' }).filled, 0); // 0 占位算待录入
  assert.equal(paramCompleteness({ max_torque: '55' }).filled, 1);
  assert.ok(DEEP_PARAM_GROUPS.some(g => g.key === 'package'));
});

test('frontend and api param lists stay in sync', () => {
  const apiSource = read('../../admin-api/master-data-params.js');
  for (const param of DEEP_PARAMS) assert.ok(apiSource.includes(`'${param.code}'`), param.code);
});

test('framework A/B surfaces are wired: procurement nav, live ledger, sku search, residue', () => {
  const app = read('../src/App.jsx');
  assert.match(app, /\['procurement','采购管理'\]/); // 采购模块导航入口
  assert.match(app, /matchedSkus/); // 全局搜索到 SKU 级
  assert.match(app, /focusSku/);
  const ledger = read('../src/pages/ModuleLedger.jsx');
  assert.match(ledger, /api\.moduleLedger\(\)/); // 台账改真实状态
  assert.doesNotMatch(ledger, /server\/payments\.js/); // 旧接入点下线
  assert.doesNotMatch(ledger, /status: 'done'/);
  const wizard = read('../src/pages/CreateVehicleWizard.jsx');
  assert.match(wizard, /待录入/);
  assert.match(wizard, /停用 \/ 残留 SKU/);
  assert.match(wizard, /字典未建/);
  const list = read('../src/pages/ListPage.jsx');
  assert.match(list, /paramCompleteness\(p\.specs\)/);
});
