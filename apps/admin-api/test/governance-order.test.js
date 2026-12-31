// UNIT_TEST_NO_DATABASE
const test=require('node:test');const assert=require('node:assert');
const {viewerMayRead,domainForPath,foldLockedPeriods}=require('../governance');
const {bucketOf,summarizeChain}=require('../order-overview');
test('viewer未设范围全域只读,设范围域外拒绝',()=>{
 assert.equal(viewerMayRead('/api/finance',null),true);
 assert.equal(viewerMayRead('/api/finance',['mall']),false);
 assert.equal(viewerMayRead('/api/storefront/orders',['mall']),true);
 assert.equal(viewerMayRead('/api/unknown-thing',['mall']),false);
 assert.equal(domainForPath('/api/orders/overview'),'operations');
});
test('期间锁折叠',()=>{
 const locked=foldLockedPeriods([{action:'finance.period.lock',period:'2026-11'},{action:'finance.period.lock',period:'2026-12'},{action:'finance.period.unlock',period:'2026-11'}]);
 assert.deepEqual(locked.map(x=>x.period),['2026-12']);
});
test('三链归桶不跨链',()=>{
 assert.equal(bucketOf('storefront','submitted'),'pending');
 assert.equal(bucketOf('dealer','quoted'),'fulfilling');
 assert.equal(bucketOf('sales','WAIT_PRODUCTION'),'pending');
 const s=summarizeChain('storefront',[{status:'submitted',count:2},{status:'weird',count:1}],[{currency:'EUR',amount:'10',orders:1}],[]);
 assert.equal(s.total,3);assert.equal(s.buckets.other,1);assert.equal(s.amounts[0].currency,'EUR');
});
