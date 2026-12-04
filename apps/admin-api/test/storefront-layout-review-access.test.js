'use strict';
// UNIT_TEST_NO_DATABASE
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Fastify=require('fastify');
const {apiAccessHook}=require('../access-policy');

test('only the signed homepage review confirmation route may receive an anonymous POST',async t=>{
 const app=Fastify();
 app.addHook('onRequest',apiAccessHook({user:async()=>null},()=>''));
 app.post('/api/site/layout-draft/release-review-confirm',{config:{publicLayoutReviewConfirm:true}},async()=>({ok:true}));
 app.post('/api/site/layout-draft/publish',{config:{publicLayoutReviewConfirm:false}},async()=>({ok:true}));
 t.after(()=>app.close());
 const confirm=await app.inject({method:'POST',url:'/api/site/layout-draft/release-review-confirm',payload:{token:'invalid'}});
 assert.equal(confirm.statusCode,200);
 const publish=await app.inject({method:'POST',url:'/api/site/layout-draft/publish',payload:{}});
 assert.equal(publish.statusCode,401);
});

test('homepage preview and both publication routes bind the authenticated administrator UUID, not the audit username',async t=>{
 const {registerCatalogRoutes}=require('../catalog');
 const {runAsActor,currentActor}=require('../audit-context');
 const app=Fastify();
 const admin={id:'018fa95e-01ff-7abc-93b0-4d1468a58129',username:'home-review-admin',role:'admin'};
 const calls=[];
 app.addHook('onRequest',(req,_reply,done)=>{req.user=admin;runAsActor(admin.username,done);});
 const capture=name=>async(body,reviewActor)=>{
  calls.push({name,reviewActor,auditActor:currentActor(),requestedActor:body.reviewActor});
  return {ok:true};
 };
 registerCatalogRoutes(app,{catalog:{
  startStorefrontLayoutReview:capture('start'),
  publishStorefrontLayoutDraft:capture('publish'),
  publishStorefrontLocale:capture('publish-locale'),
 }});
 t.after(()=>app.close());
 for(const [route,scope] of [['release-review','all'],['publish','all'],['release-review','de'],['publish-locale','de']]){
  const response=await app.inject({method:'POST',url:'/api/site/layout-draft/'+route,payload:{expectedVersion:26,scope,reviewActor:'ignored-client-value'}});
  assert.equal(response.statusCode,200,response.body);
 }
 assert.deepEqual(calls,['start','publish','start','publish-locale'].map(name=>({name,reviewActor:admin.id,auditActor:admin.username,requestedActor:'ignored-client-value'})));
});
