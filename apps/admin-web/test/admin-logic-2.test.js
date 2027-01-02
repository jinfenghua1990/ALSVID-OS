import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('finance reports: failed sections not shown as empty, missing sections rendered',()=>{
 const s=read('src/pages/FinanceReports.jsx');
 assert.match(s,/cashflow === null \? '现金流读取失败/);assert.match(s,/tax === null \? '税务汇总读取失败/);
 for(const k of ['staleDrafts','duplicates','solo','balances'])assert.ok(s.includes(`data.${k}`),k);
 assert.match(s,/仅显示前 24 行/);
});
test('shop overview completeness uses per-product thumb and enabled pending',()=>{
 const s=read('src/pages/ShopOverview.jsx');
 assert.match(s,/missingThumb = enabled\.filter\(p => !productThumbUrl\(p\)\)/);
 assert.doesNotMatch(s,/assetTotal \? 0 : products\.length/);
 assert.match(s,/pendingPublish = enabled\.filter/);
});
test('health flags partial SKU pricing and unverified price',()=>{
 const s=read('src/pages/ShopProductList.jsx');
 assert.match(s,/部分 SKU 未定价/);assert.match(s,/价格未核验/);
});
test('factory toggle guarded with busy and confirm',()=>{
 const s=read('src/pages/FactoriesPage.jsx');
 assert.match(s,/if\(toggling\)return/);assert.match(s,/window\.confirm/);assert.match(s,/disabled=\{toggling===row\.id\}/);
});
test('viewer settings nav hides admin-only pages, no blank page',()=>{
 const s=read('src/App.jsx');
 assert.match(s,/仅管理员可查看连接状态/);assert.match(s,/仅管理员可访问数据安全中心/);
});
test('ledger CSV export and all-vehicle missing-params export',()=>{
 assert.match(read('src/pages/ModuleLedger.jsx'),/导出台账 CSV/);
 assert.match(read('src/pages/ListPage.jsx'),/全部车型待补参数\.csv/);
});
test('finance VAT summary does not display mixed legacy values or assume deductibility',()=>{
 const s=read('src/pages/FinanceReports.jsx');
 for (const key of ['salesNet','salesTax','purchaseNet','purchaseTax','otherNet','otherTax','otherDocs']) assert.match(s,new RegExp('r\\.'+key));
 assert.match(s,/不显示混合税额/);
 assert.match(s,/不代表可抵扣进项税/);
 assert.doesNotMatch(s,/money\(r\.(net|tax), r\.currency\)/);
});
