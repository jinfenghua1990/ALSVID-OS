'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {emailOf,codeHash,config,sendCode}=require('../consumer-registration');
test('registration disabled unless explicitly configured; normalize emails and bind code to challenge',()=>{
 assert.equal(config({}),null);
 assert.equal(config({ALSVID_CONSUMER_REGISTRATION:'1',RESEND_API_KEY:'x',ALSVID_MAIL_FROM:'x',ALSVID_REGISTRATION_SECRET:'short'}),null);
 assert.equal(emailOf(' User@Example.com '),'user@example.com');
 assert.throws(()=>emailOf('admin'));
 assert.notEqual(codeHash('secret','id1','user@example.com','12345678'),codeHash('secret','id2','user@example.com','12345678'));
});
test('mail request requires provider acknowledgement and never sends passwords',async()=>{
 let body;await sendCode({apiKey:'test',from:'sender@example.com'},'user@example.com','id','12345678','de',async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');body=JSON.parse(opts.body);return {ok:true,json:async()=>({id:'mail'})}});
 assert.match(body.text,/12345678/);assert.equal(body.to[0],'user@example.com');
 assert.equal(body.reply_to,'service@alsvidbike.com');assert.match(body.text,/service@alsvidbike\.com/);
 await assert.rejects(sendCode({apiKey:'test',from:'sender@example.com'},'user@example.com','id','12345678','en',async()=>({ok:false})),/邮件服务/);
});

test('customer verification email replies go to the existing Feishu service mailbox in every supported locale', async()=>{
 for (const locale of ['de','en','zh','unknown']) {
  let body; await sendCode({apiKey:'test',from:'ALSVID <noreply@alsvidbike.com>'},'user@example.com','id','12345678',locale,async(url,opts)=>{body=JSON.parse(opts.body);return {ok:true,json:async()=>({id:'mail'})}});
  assert.equal(body.from,'ALSVID <noreply@alsvidbike.com>');
  assert.equal(body.reply_to,'service@alsvidbike.com');
  assert.match(body.text,/service@alsvidbike\.com/);
  assert.match(body.text,/12345678/);
 }
});

test('registration send quotas allow 5/minute, 10/10 minutes and 15/24 hours per normalized email',async()=>{
 const {createConsumerRegistration}=require('../consumer-registration');
 const now=Date.now(),email='user@example.com';
 const makeHistory=(minutes,account=email)=>minutes.map(age=>({email:account,created:now-age*60000}));
 async function attempt(history,allowed){
  let inserted=0,delivered=0,locked=false;
  const client={release(){},async query(sql,params){
   if(sql.includes('pg_advisory_xact_lock')){locked=true;return {}}
   if(sql.includes('SELECT 1 FROM app_users'))return {rowCount:1};
   if(sql.startsWith('SELECT\n')){
    assert.equal(locked,true);
    assert.deepEqual(params,[email]);
    // Interpret the exact rolling windows configured in the SQL against the fixture.
    const count=(minutes,account)=>history.filter(r=>r.created>now-minutes*60000&&(!account||r.email===account)).length;
    const rows={};
    for(const m of sql.matchAll(/count\(\*\) FILTER\(WHERE (email=\$1 AND )?created_at>now\(\)-interval '(\d+) (minutes?|hours?)'\)::int AS (\w+)/g)){
      rows[m[4]]=count(Number(m[2])*(m[3].startsWith('hour')?60:1),m[1]?email:null);
    }
    assert.deepEqual(Object.keys(rows).sort(),['email_day','email_minute','email_ten_minutes','hourly']);
    return {rows:[rows]};
   }
   if(sql.startsWith('INSERT INTO consumer_registration_challenges')){assert.equal(locked,true);inserted++;assert.equal(params[1],email)}
   return {};
  }};
  const pool={connect:async()=>client,query:async()=>({})};
  const registration=createConsumerRegistration(pool,{getConfig:()=>({secret:'unit-test-secret'}),deliver:async()=>{delivered++}});
  const promise=registration.start({email:' USER@Example.com ',locale:'zh'});
  if(allowed){const r=await promise;assert.equal(r.expiresIn,600);assert.match(r.challengeId,/^[a-f0-9-]{36}$/);}
  else await assert.rejects(promise,{statusCode:429});
  assert.equal(inserted,allowed?1:0);assert.equal(delivered,allowed?1:0);
 }
 await attempt(makeHistory([0.1,0.2,0.3,0.4]),true);
 await attempt(makeHistory([0.1,0.2,0.3,0.4,0.5]),false);
 await attempt(makeHistory([1,2,3,4,5,6,7,8,9]),true);
 await attempt(makeHistory([1,2,3,4,5,6,7,8,9,9.5]),false);
 await attempt(makeHistory(Array.from({length:14},(_,i)=>11+i*10)),true);
 await attempt(makeHistory(Array.from({length:15},(_,i)=>11+i*10)),false);
 await attempt(makeHistory(Array.from({length:15},(_,i)=>1440+i)),true);
 await attempt(makeHistory([0.1,0.2,0.3,0.4,0.5],'other@example.com'),true);
 await attempt(makeHistory(Array(60).fill(20),'other@example.com'),false);
});
