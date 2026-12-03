'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const db=require('../db-pool');
const id='00000000-0000-4000-8000-000000000001';
const draft={languages:{zh:{title:'双十一版'}}};
const published={languages:{zh:{title:'日常版'}}};
const calls=[];
const c={
 async query(sql,args=[]){
  calls.push({sql,args});
  if(sql.includes('SELECT l.id'))return {rows:[{id,revision:7,publishedRevision:5,draft,published,channel:'website',slug:'bike'}]};
  if(sql.includes('SELECT s.code'))return {rows:[{sku:'bike-1',prices:[]}]};
  if(sql.includes('RETURNING revision'))return {rows:[{revision:8}]};
  return {rows:[]};
 },
 release(){},
};
const old=db.createPool;db.createPool=()=>({connect:async()=>c,end:async()=>{}});
const {createStorefrontListingStore}=require('../storefront-listings');db.createPool=old;
const store=createStorefrontListingStore('test',{onPublicationChanged:()=>assert.fail('Archiving must not publish or revalidate')});

test('named snapshot freezes saved draft without touching publication or current prices',async()=>{
 const result=await store.saveSnapshot(id,{revision:7,label:' 双十一版 '});
 assert.deepEqual(result,{revision:8,label:'双十一版',publishedRevision:5});
 const v=calls.find(({sql})=>sql.includes('INSERT INTO storefront_listing_versions'));
 assert.equal(v.args[2],'snapshot');assert.deepEqual(JSON.parse(v.args[3]),draft);assert.equal(v.args[9],'双十一版');
 assert.equal(calls.some(({sql})=>/SET\s+published|UPDATE\s+storefront_listing_prices/.test(sql)),false);
 assert.ok(calls.some(({sql})=>sql==='COMMIT'));
});

test('unnamed and stale snapshots cannot write',async()=>{
 calls.length=0;
 await assert.rejects(store.saveSnapshot(id,{revision:7,label:' '}),/版本名称/);
 assert.equal(calls.length,0);
 await assert.rejects(store.saveSnapshot(id,{revision:6,label:'旧窗口'}),e=>e.statusCode===409);
 assert.ok(calls.some(({sql})=>sql==='ROLLBACK'));
 assert.equal(calls.some(({sql})=>sql.includes('INSERT INTO storefront_listing_versions')),false);
});
