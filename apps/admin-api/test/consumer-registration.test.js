'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {emailOf,codeHash,config,sendCode}=require('../consumer-registration');
test('registration disabled unless explicitly configured; normalize emails and bind code to challenge',()=>{
 assert.equal(config({}),null);
 assert.equal(config({ALSVID_CONSUMER_REGISTRATION:'1',RESEND_API_KEY:'x',ALSVID_MAIL_FROM:'x',ALSVID_REGISTRATION_SECRET:'short'}),null);
 assert.equal(emailOf(' User@Example.com '),'user@example.com');
 assert.throws(()=>emailOf('admin'));
 assert.notEqual(codeHash('secret','id1','user@example.com','123456'),codeHash('secret','id2','user@example.com','123456'));
});
test('mail request requires provider acknowledgement and never sends passwords',async()=>{
 let body;await sendCode({apiKey:'test',from:'sender@example.com'},'user@example.com','id','123456','de',async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');body=JSON.parse(opts.body);return {ok:true,json:async()=>({id:'mail'})}});
 assert.match(body.text,/123456/);assert.equal(body.to[0],'user@example.com');
 assert.equal(body.reply_to,'service@alsvidbike.com');assert.match(body.text,/service@alsvidbike\.com/);
 await assert.rejects(sendCode({apiKey:'test',from:'sender@example.com'},'user@example.com','id','123456','en',async()=>({ok:false})),/邮件服务/);
});

test('customer verification email replies go to the existing Feishu service mailbox in every supported locale', async()=>{
 for (const locale of ['de','en','zh','unknown']) {
  let body; await sendCode({apiKey:'test',from:'ALSVID <noreply@alsvidbike.com>'},'user@example.com','id','123456',locale,async(url,opts)=>{body=JSON.parse(opts.body);return {ok:true,json:async()=>({id:'mail'})}});
  assert.equal(body.from,'ALSVID <noreply@alsvidbike.com>');
  assert.equal(body.reply_to,'service@alsvidbike.com');
  assert.match(body.text,/service@alsvidbike\.com/);
  assert.match(body.text,/123456/);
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
  const registration=createConsumerRegistration(pool,{getConfig:()=>({secret:'unit-test-secret'}),deliver:async(_cfg,_email,_id,code)=>{assert.match(code,/^[0-9]{6}$/);delivered++}});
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

test('registration verifies 6-digit codes and 8–20 character passwords containing letters and digits', async()=>{
 const {createConsumerRegistration}=require('../consumer-registration');
 const {uuidv7}=require('../uuidv7');
 const {verifyPassword}=require('../passwords');
 const cfg={secret:'test-secret'},email='test@example.com',id=uuidv7(),code='012345';
 const base={email,challengeId:id,code,password:'Abcdef12'};
 let connected=0,created=0;
 const client={release(){},async query(sql,params){
  if(sql.startsWith('SELECT email,code_hash'))return {rows:[{email,code_hash:codeHash(cfg.secret,id,email,code),attempts:0,used_at:null,delivered:true,valid:true}]};
  if(sql.startsWith('SELECT 1 FROM app_users'))return {rowCount:1};
  if(sql.startsWith('INSERT INTO app_users')){
   created++;
   assert.equal(params[1],email);
   assert.equal(await verifyPassword(base.password,params[2],params[3]),true);
   return {rows:[{id:params[0]}]};
  }
  return {};
 }};
 const registration=createConsumerRegistration({connect:async()=>{connected++;return client}},{getConfig:()=>cfg});
 for(const input of [
  {...base,code:'12345678'},{...base,code:'12345'},{...base,code:'abcdef'},
  {...base,password:'Abcde12'},{...base,password:'abcdefgh'},{...base,password:'12345678'},
  {...base,password:'a1'.repeat(11)},
 ]){
  await assert.rejects(registration.verify(input),{statusCode:400});
 }
 assert.equal(connected,0);
 assert.deepEqual(await registration.verify(base),{ok:true});
 assert.equal(connected,1);
 assert.equal(created,1);
});

test('email-code sign-in issues one session only to an enabled verified consumer; purposes cannot be exchanged',async()=>{
 const {createConsumerRegistration}=require('../consumer-registration');
 const {createHash}=require('node:crypto');
 const cfg={secret:'test-secret'},email='customer@example.com';
 let challenge,recipient,code,mode,eligible=true,session=null,loginAudit=null;
 const client={release(){},async query(sql,params){
  if(sql.includes('pg_advisory_xact_lock'))return {};
  if(sql.startsWith('SELECT 1 FROM app_users'))return {rowCount:1};
  if(sql.startsWith('SELECT\n'))return {rows:[{hourly:0,email_minute:0,email_ten_minutes:0,email_day:0}]};
  if(sql.startsWith('INSERT INTO consumer_registration_challenges')){
   challenge={id:params[0],email:params[1],code_hash:params[2],attempts:0,used_at:null,delivered:false,valid:true};
   return {};
  }
  if(sql.startsWith('SELECT email,code_hash'))return {rows:[challenge]};
  if(sql.includes('attempts=attempts+1')){challenge.attempts++;return {}}
  if(sql.includes('SET used_at=now()')){challenge.used_at=new Date();return {}}
  if(sql.startsWith('SELECT u.id,u.username,u.role')){
   assert.match(sql,/JOIN consumer_registrations/);
   assert.match(sql,/u.enabled AND u.role='owner' FOR UPDATE OF u/);
   return {rows:eligible?[{id:'consumer',username:email,role:'owner'}]:[]};
  }
  if(sql.startsWith('INSERT INTO app_sessions')){session=params;return {}}
  if(sql.startsWith('INSERT INTO audit_log')){loginAudit=params;return {}}
  if(sql.startsWith('INSERT INTO app_users'))assert.fail('OTP login must never create a user');
  return {};
 }};
 const pool={connect:async()=>client,async query(sql,params){
  if(sql.startsWith('SELECT 1 FROM app_users u JOIN consumer_registrations')){
   assert.match(sql,/u.enabled AND u.role='owner'/);return {rowCount:eligible?1:0};
  }
  if(sql.includes('SET delivered=true')){assert.equal(params[0],challenge.id);challenge.delivered=true;}
  return {};
 }};
 const registration=createConsumerRegistration(pool,{getConfig:()=>cfg,deliver:async(_cfg,address,id,value,_locale,purpose)=>{
  assert.equal(id,challenge.id);recipient=address;code=value;mode=purpose;
 }});
 const begin=async()=>{
  const result=await registration.loginStart({email,locale:'zh'});
  assert.equal(result.expiresIn,600);assert.equal(result.challengeId,challenge.id);
  return {email,challengeId:result.challengeId,code};
 };
 let input=await begin();
 assert.equal(recipient,email);assert.equal(mode,'login');assert.match(code,/^[0-9]{6}$/);
 assert.notEqual(challenge.code_hash,codeHash(cfg.secret,challenge.id,email,code));
 await assert.rejects(registration.verify({...input,password:'Abcdef12'}),{statusCode:400});
 assert.equal(challenge.attempts,1);assert.equal(session,null);
 const result=await registration.loginVerify(input);
 assert.deepEqual(result.user,{username:email,role:'owner'});
 assert.match(result.token,/^[A-Za-z0-9_-]{43}$/);
 assert.deepEqual(session,[createHash('sha256').update(result.token).digest('hex'),'consumer']);
 assert.deepEqual(loginAudit,[email,'consumer.login','accounts/consumer',JSON.stringify({method:'email_code'})]);
 await assert.rejects(registration.loginVerify(input),{statusCode:401});
 session=null;input=await begin();challenge.valid=false;
 await assert.rejects(registration.loginVerify(input),{statusCode:401});
 assert.equal(session,null);
 input=await begin();challenge.attempts=5;
 await assert.rejects(registration.loginVerify(input),{statusCode:401});
 assert.equal(session,null);
 const registered=await registration.start({email,locale:'zh'});
 await assert.rejects(registration.loginVerify({email,challengeId:registered.challengeId,code}),{statusCode:401});
 assert.equal(session,null);
 input=await begin();eligible=false;
 await assert.rejects(registration.loginVerify(input),{statusCode:401});
 assert.equal(session,null);
 recipient=null;input=await begin();
 assert.equal(recipient,null);assert.equal(challenge.delivered,false);
 await assert.rejects(registration.loginVerify(input),{statusCode:401});
 assert.equal(session,null);
});

test('login verification emails have separate subjects and preserve the service reply address',async()=>{
 for(const locale of ['de','en','zh']){
  let login,registration;
  const capture=target=>async(_url,{body})=>{target(JSON.parse(body));return {ok:true,json:async()=>({id:'sent'})}};
  const cfg={apiKey:'test',from:'noreply@alsvidbike.com'};
  await sendCode(cfg,'test@example.com','id','012345',locale,capture(v=>login=v),'login');
  await sendCode(cfg,'test@example.com','id','012345',locale,capture(v=>registration=v));
  assert.notEqual(login.subject,registration.subject);
  assert.equal(login.reply_to,'service@alsvidbike.com');
  assert.match(login.text,/012345/);
 }
});
