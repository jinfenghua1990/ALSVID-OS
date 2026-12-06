'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {uuidv7}=require('../uuidv7');
const {createConsumerManagementStore,registerConsumerManagementRoutes,listParameters}=require('../consumer-management');

test('consumer listing validates filters, paginates, and reads only registered owner accounts without secrets',async()=>{
 const calls=[],pool={query:async(sql,params)=>{calls.push([sql,params]);return {rows:sql.startsWith('SELECT count')?[{total:2,enabled:1,newToday:1,filtered:1}]:[{id:'customer'}]}}};
 const store=createConsumerManagementStore(pool);
 assert.deepEqual(listParameters({page:'2',q:'  Test@Example.com ',status:'enabled'}),{page:2,q:'test@example.com',status:'enabled'});
 for(const input of [{page:0.5},{page:10001},{status:'admin'},{q:'x'.repeat(255)}])await assert.rejects(store.list(input),{statusCode:400});
 assert.deepEqual(await store.list({page:2,q:'Test@Example.com',status:'enabled'}),{items:[{id:'customer'}],stats:{total:2,enabled:1,newToday:1,filtered:1},page:2,pageSize:50});
 assert.equal(calls.length,2);
 for(const [sql,params] of calls){
  assert.match(sql,/JOIN consumer_registrations c ON c.user_id=u.id WHERE u.role='owner'/);
  assert.doesNotMatch(sql,/password_hash|password_salt|token_hash|code_hash/i);
  assert.equal(params[0],'test@example.com');
  assert.equal(params[1],'enabled');
 }
 assert.match(calls[1][0],/LIMIT 50 OFFSET \$3/);
 assert.equal(calls[1][1][2],50);
 assert.match(calls[1][0],/action='consumer.login'/);
 assert.match(calls[1][0],/max\(created_at\).*FROM app_sessions/);
});

test('consumer detail uses account UUID ownership, never email guesses and never reads secret fields',async()=>{
 const id=uuidv7(),entityUuid=uuidv7(),calls=[];
 const store=createConsumerManagementStore({query:async(sql,params)=>{
  calls.push([sql,params]);
  return {rows:sql.startsWith('WITH p')?[{id,entityUuid,email:'owner@example.invalid'}]:[]};
 }});
 const detail=await store.detail(id);
 assert.equal(detail.account.id,id);
 assert.deepEqual(Object.keys(detail).sort(),['account','addresses','appointments','detailLimit','notifications','orders','services','vehicleRequests','vehicles'].sort());
 assert.equal(calls.length,8);
 for(const [sql,params] of calls.slice(1)){
  assert.match(sql,/WHERE (?:\w+\.)?(?:user_id|owner_user_uuid)=\$1/);
  assert.equal(params[0],sql.includes('owner_user_uuid')?entityUuid:id);
  assert.match(sql,/LIMIT 100$/);
  assert.doesNotMatch(sql,/password_hash|password_salt|token_hash|code_hash|delivery->>/i);
 }
 await assert.rejects(store.detail('invalid'),{statusCode:404});
 const missing=createConsumerManagementStore({query:async()=>({rows:[]})});
 await assert.rejects(missing.detail(id),{statusCode:404});
});

test('consumer management requires admin authorization even when route directly invoked',async()=>{
 const handlers={},calls=[];
 registerConsumerManagementRoutes({get:(path,fn)=>{handlers[path]=fn}},{
  list:async input=>{calls.push(input);return {items:[]}},detail:async id=>{calls.push(id);return {account:{id}}}
 });
 const id=uuidv7();
 for(const [path,handler] of Object.entries(handlers)){
  for(const role of [undefined,'viewer','dealer','owner','supplier','admin']){
   const reply={statusCode:200,headers:{},header(k,v){this.headers[k]=v;return this},code(n){this.statusCode=n;return this},send(v){return v}};
   await handler({user:role?{role}:null,query:{page:1},params:{id}},reply);
   assert.equal(reply.statusCode,role==='admin'?200:403,path);
   assert.equal(reply.headers['Cache-Control'],'no-store');
  }
 }
 assert.equal(calls.length,2);
});
