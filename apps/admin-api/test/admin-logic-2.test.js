'use strict';const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('finance reports: errors surfaced, anomaly counts not LIMIT-truncated',()=>{
 const s=read('finance-reports.js');
 assert.match(s,/const errors = Object\.entries\(sections\)/);
 assert.match(s,/fin-read-error/);assert.match(s,/count\(\*\)::int AS n FROM finance_v_obligations/);
 assert.doesNotMatch(s,/push\('fin-overdue'[^)]*overdue\?\.length\)/);
});
test('customers: email format validated, non-B2B phone/email dedupe',()=>{
 const s=read('customers.js');
 assert.match(s,/客户邮箱格式无效/);assert.match(s,/同电话\/邮箱客户已存在/);
});
test('module ledger data-completeness probe covers gallery/price/i18n',()=>{
 const s=read('module-ledger.js');
 assert.match(s,/data-completeness/);assert.match(s,/SKU 公开价覆盖/);assert.match(s,/三语标题缺失/);assert.match(s,/零图/);
});
