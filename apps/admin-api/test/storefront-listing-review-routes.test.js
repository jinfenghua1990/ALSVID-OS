'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { runAsActor } = require('../audit-context');
const { registerStorefrontListingRoutes } = require('../storefront-listings');

function setup() {
  const routes=new Map(),calls=[];
  const store={
    startReview:async(id,locale,actor,targetRevision)=>{calls.push({id,locale,actor,targetRevision});return {session:'session-1',revision:9,slots:Array.from({length:6},(_,i)=>({token:`ticket-${i}`}))}},
    reviewPreview:async token=>({receipt:'receipt-1',session:'session-1',document:{languages:{en:{title:'Bike'}}},token}),
    publish:async(id,body)=>{calls.push({publish:id,body});return {id}},
  };
  registerStorefrontListingRoutes({route:route=>routes.set(`${route.method} ${route.url}`,route)},store);
  const invoke=async(key,req,reply={})=>{
    Object.assign(reply,{header(name,value){this.headers||={};this.headers[name]=value;return this},code(status){this.statusCode=status;return this},send(body){this.body=body;return body}});
    return routes.get(key).handler(req,reply);
  };
  return {calls,invoke};
}

test('listing review start is admin-only and preview is no-store with noindex headers',async()=>{
  const {calls,invoke}=setup();
  const deniedReply={};
  await invoke('POST /api/storefront/listings/:id/release-review',{params:{id:'listing-1'},body:{locale:'en'},user:{role:'owner'}},deniedReply);
  assert.equal(deniedReply.statusCode,403);
  await runAsActor('admin@example.test',()=>invoke('POST /api/storefront/listings/:id/release-review',{params:{id:'listing-1'},body:{locale:'en',targetRevision:4},user:{role:'admin'}}));
  assert.deepEqual(calls[0],{id:'listing-1',locale:'en',actor:'admin@example.test',targetRevision:4});
  const reply={};
  const preview=await invoke('GET /api/storefront/listings/release-review-preview',{query:{token:'signed-ticket'}},reply);
  assert.equal(preview.receipt,'receipt-1');
  assert.equal(reply.headers['Cache-Control'],'no-store');
  assert.equal(reply.headers['X-Robots-Tag'],'noindex, nofollow');
});
