const {test}=require('node:test');
const assert=require('node:assert/strict');
const {siteShellOf,assertShellDocument,assertPublishedLegalLinks}=require('../cms');
test('optional marketing defaults to disabled; valid content normalized',()=>{
 assert.deepEqual(siteShellOf({kind:'announcement',text:' Sale ',href:'/de/e-bikes'}),{kind:'announcement',enabled:false,text:'Sale',href:'/de/e-bikes'});
});
test('reject unsafe global navigation links and wrong area types',()=>{
 for(const href of ['javascript:alert(1)','//example.com','/\\example.com'])assert.throws(()=>siteShellOf({kind:'header',links:[{label:'bad',href}]}));
 assert.throws(()=>assertShellDocument('/site-shell/footer','custom',{blocks:[],siteShell:{kind:'footer'}}));
 assert.throws(()=>assertShellDocument('/site-shell/footer','shared_module',{blocks:[],siteShell:{kind:'header'}}));
 assert.doesNotThrow(()=>assertShellDocument('/site-shell/footer','shared_module',{blocks:[],siteShell:{kind:'footer'}}));
});
test('shared modules cannot publish internal legal links without a published locale page',async()=>{
 const config=siteShellOf({kind:'footer',groups:[{title:'Legal',links:[{label:'Notice',href:'/de/legal/impressum?from=footer'}]}]});
 await assert.rejects(()=>assertPublishedLegalLinks(config,async(locale,path)=>{
  assert.equal(locale,'de');assert.equal(path,'/legal/impressum');return null;
 }),{statusCode:422});
});
test('shared modules reject placeholder legal content and allow complete pages',async()=>{
 const config=siteShellOf({kind:'footer',groups:[{title:'Legal',links:[{label:'Terms',href:'/zh/legal/agb'}]}]});
 await assert.rejects(()=>assertPublishedLegalLinks(config,async()=>({published:{blocks:[{props:{body:'{{TODO_SELLER_NAME}}'}}]}})),{statusCode:422});
 await assert.doesNotReject(()=>assertPublishedLegalLinks(config,async(locale,path)=>{
  assert.equal(locale,'zh');assert.equal(path,'/legal/agb');return {published:{blocks:[{props:{body:'已审核条款'}}]}};
 }));
});
test('external and non-legal links do not trigger legal-page lookup',async()=>{
 const config=siteShellOf({kind:'footer',groups:[{title:'Links',links:[{label:'Bikes',href:'/zh/e-bikes'},{label:'Social',href:'https://example.com'}]}]});
 await assert.doesNotReject(()=>assertPublishedLegalLinks(config,async()=>{throw Error('unexpected lookup')}));
});
