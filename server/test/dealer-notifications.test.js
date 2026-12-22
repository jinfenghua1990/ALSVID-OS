'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Fastify=require('fastify');
const {registerAssetLibraryRoutes}=require('../asset-library');
const {apiAccessHook}=require('../access-policy');

test('dealer event notifications are scoped to authenticated dealer routes',async t=>{
 const calls=[],app=Fastify();
 app.addHook('onRequest',apiAccessHook({user:async role=>role?{role,id:`user-${role}`}:null},req=>req.headers['test-role']));
 registerAssetLibraryRoutes(app,{dealerNotifications:async user=>{calls.push(['list',user.id]);return {items:[],unreadCount:0}},markDealerNotificationRead:async(user,id)=>{calls.push(['read',user.id,id]);return {id,readAt:'2026-11-28T00:00:00Z'}}});
 t.after(()=>app.close());
 const list='/api/portal/dealer/center/notifications',read=list+'/0190f000-0000-7000-8000-000000000001/read';
 for(const role of [null,'owner','admin','viewer','supplier']){
  const headers=role?{'test-role':role}:{};
  assert.notEqual((await app.inject({url:list,headers})).statusCode,200);
  assert.notEqual((await app.inject({url:read,method:'POST',headers})).statusCode,200);
 }
 const listed=await app.inject({url:list,headers:{'test-role':'dealer'}});
 assert.equal(listed.statusCode,200);assert.equal(listed.headers['cache-control'],'no-store');
 const marked=await app.inject({url:read,method:'POST',headers:{'test-role':'dealer'}});
 assert.equal(marked.statusCode,200);
 assert.deepEqual(calls,[['list','user-dealer'],['read','user-dealer','0190f000-0000-7000-8000-000000000001']]);
});

test('dealer notification triggers cover administrator order and return decisions',()=>{
 const migration=fs.readFileSync(path.join(__dirname,'../migrations/199_dealer_event_notifications.sql'),'utf8');
 for(const event of ['dealer_order_quoted','dealer_order_rejected','dealer_order_shipped','dealer_return_approved','dealer_return_rejected','dealer_return_received'])assert.ok(migration.includes(`'${event}'`));
 assert.match(migration,/OLD\.status IS NOT DISTINCT FROM NEW\.status THEN RETURN NEW/);
 assert.match(migration,/AFTER UPDATE OF status ON alsvid_v2\.dealer_orders/);
 assert.match(migration,/AFTER UPDATE OF status ON alsvid_v2\.dealer_order_return_requests/);
});
