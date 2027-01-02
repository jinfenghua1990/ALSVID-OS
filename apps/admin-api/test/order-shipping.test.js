'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Fastify=require('fastify');
const {uuidv7}=require('../uuidv7');
const {apiAccessHook}=require('../access-policy');
const {registerStorefrontOrderRoutes}=require('../storefront-orders');
const {rateOrder,checkEstimate,checkAllocation}=require('../order-shipping');
const {assertReserved,assertNoPendingPayment,settlementInput}=require('../payment-safety');

test('only admin can estimate shipping and the result is never cached',async t=>{
 const app=Fastify();
 t.after(()=>app.close());
 app.addHook('onRequest',apiAccessHook({user:async role=>role?{role}:null},req=>req.headers.role));
 let calls=0;
 registerStorefrontOrderRoutes(app,{estimateShipping:async()=>{calls++;return {amountMinor:100}}});
 for(const role of ['','owner','viewer','dealer','supplier','admin']){
   const reply=await app.inject({method:'POST',url:'/api/storefront/orders/'+uuidv7()+'/shipping-estimate',headers:{role},payload:{}});
   assert.equal(reply.statusCode,role==='admin'?200:role?403:401);
   assert.equal(reply.headers['cache-control'],'no-store');
 }
 assert.equal(calls,1);
});

test('quote uses only order prices and destination, rejects stale or invalid routes',async()=>{
 const itemId=uuidv7(),skuUuid=uuidv7(),warehouseUuid=uuidv7();
 const item={skuUuid,sku:'A',quantity:2,currency:'EUR',unitPrice:'12.00'};
 const order={id:uuidv7(),currency:'EUR',items:[item],subtotal_minor:'2400',delivery:{country:'德国',postalCode:'10115'}};
 const route={itemId,warehouseId:'W',method:'standard',quantity:0,unitPriceMinor:0,authorizedGift:true,fulfillment:'virtual'};
 const stock={...item,id:itemId,warehouseUuid,kind:'vehicle',available:2,balance:3,ledger:3};
 const template={id:uuidv7(),revision:1,warehouse_id:'W',config:{warehouseId:'W',name:'Berlin',method:'standard',country:'DE',currency:'EUR',enabled:true,priority:1,mode:'per_item',rateMinor:200,postalPrefix:'10'}};
 const c={query:async sql=>({rows:sql.includes('shipping_rate_template_versions')?[template]:[stock]})};
 const calculate=(list=[route])=>rateOrder(c,order,list,v=>Number(v)*100);
 const first=await calculate();
 assert.equal(first.amountMinor,400);
 assert.equal(first.destination.country,'DE');
 assert.throws(()=>checkEstimate(first,{...first,amountMinor:0},0),/重新测算/);
 await assert.rejects(calculate([route,route]),/重复/);
 assert.throws(()=>checkAllocation(first,[route],new Map([['W',{warehouseUuid:uuidv7()}]])),/仓库/);
 stock.available=1;
 await assert.rejects(calculate(),/库存不足/);
 stock.available=2;
 template.config.enabled=false;
 await assert.rejects(calculate(),/没有有效运费模板/);
});

test('payment requires every reservation and never permits another receipt while settlement is open',async()=>{
 const id=uuidv7(),intent={id:uuidv7(),provider:'stripe',status:'pending',amount_minor:400,confirmed_at:new Date()};
 const c={query:async()=>({rows:[intent]})};
 await assert.rejects(assertReserved(c,id),/预占不完整/);
 await assert.rejects(assertNoPendingPayment(c,id),/线上支付/);
 intent.status='succeeded';
 const payment=settlementInput('stripe',intent);
 await assert.rejects(assertNoPendingPayment(c,id,{...payment,id:uuidv7()}),/线上支付/);
 await assertNoPendingPayment(c,id,payment);
});

test('migration 204 is removed and stays out of migrations/',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const api=path.join(__dirname,'..');
 // A file in migrations/ changes the CX23 approved-schema hash and the host
 // deploy gate rejects the release. 204 was deleted on 2027-01-02; template
 // quotes stay gated until a future maintenance window re-creates the column
 // migration and updates approved-schema.sha256 on the host.
 assert.equal(fs.existsSync(path.join(api,'migrations','204_storefront_quote_shipping_snapshot.sql')),false);
 assert.equal(fs.existsSync(path.join(api,'migrations-pending','204_storefront_quote_shipping_snapshot.sql')),false);
});
