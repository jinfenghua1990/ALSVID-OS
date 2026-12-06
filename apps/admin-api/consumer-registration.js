'use strict';
const {createHmac,createHash,randomInt,timingSafeEqual}=require('node:crypto');
const {uuidv7,isUuidv7}=require('./uuidv7');
const {passwordHash}=require('./passwords');
const {customerMail}=require('./customer-mail-template');
const {randomBytes}=require('node:crypto');
function fail(message,statusCode=400){throw Object.assign(new Error(message),{statusCode})}
function emailOf(value){const email=typeof value==='string'?value.trim().toLowerCase():'';if(email.length>254||! /^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(email))fail('请输入有效邮箱');return email}
function codeHash(secret,id,email,code,purpose='registration'){return createHmac('sha256',secret).update(JSON.stringify(purpose==='login'?['login',id,email,code]:[id,email,code])).digest('hex')}
function config(env=process.env){return env.ALSVID_CONSUMER_REGISTRATION==='1'&&env.RESEND_API_KEY&&env.ALSVID_MAIL_FROM&&String(env.ALSVID_REGISTRATION_SECRET||'').length>=32?{apiKey:env.RESEND_API_KEY,from:env.ALSVID_MAIL_FROM,secret:env.ALSVID_REGISTRATION_SECRET}:null}
const copy={de:['ALSVID – E-Mail bestätigen','Ihr Bestätigungscode lautet: ','Der Code ist 10 Minuten gültig. Wenn Sie die Registrierung nicht angefordert haben, ignorieren Sie diese Nachricht.'],en:['ALSVID – Verify your email','Your verification code is: ','This code expires in 10 minutes. Ignore this message if you did not request registration.'],zh:['ALSVID 邮箱验证','您的验证码：','验证码10分钟内有效。如果并非本人发起，请忽略此邮件。']};
const loginCopy={de:['ALSVID – Anmeldecode','Ihr Anmeldecode lautet: ','Der Code ist 10 Minuten gültig. Wenn Sie die Anmeldung nicht angefordert haben, ignorieren Sie diese Nachricht.'],en:['ALSVID – Sign-in code','Your sign-in code is: ','This code expires in 10 minutes. Ignore this message if you did not request sign-in.'],zh:['ALSVID 登录验证码','您的登录验证码：','验证码10分钟内有效。如果并非本人发起，请忽略此邮件。']};
async function sendCode(cfg,email,id,code,locale,fetcher=fetch,purpose='registration'){
 const messages=purpose==='login'?loginCopy:copy,t=messages[locale]||messages.de;
 const response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+cfg.apiKey,'Content-Type':'application/json','Idempotency-Key':'alsvid-'+(purpose==='login'?'login':'register')+'/'+id},body:JSON.stringify(customerMail({from:cfg.from,to:[email],subject:t[0],text:t[1]+code+'\n\n'+t[2]},locale)),signal:AbortSignal.timeout(10000)});
 if(!response.ok)fail('邮件服务暂不可用',503);
 const result=await response.json();if(typeof result.id!=='string'||!result.id)fail('邮件服务未确认请求',503);
}
function createConsumerRegistration(pool,{getConfig=config,deliver=(cfg,email,id,code,locale,purpose)=>sendCode(cfg,email,id,code,locale,fetch,purpose)}={}){
 function ready(){return !!getConfig()}
 async function start(input,purpose='registration'){
  const cfg=getConfig();if(!cfg)fail('消费者注册暂未开放',503);
  const email=emailOf(input.email),id=uuidv7(),code=String(randomInt(0,1000000)).padStart(6,'0'),c=await pool.connect();
  try{
   await c.query('BEGIN');
   await c.query('SELECT pg_advisory_xact_lock(912603322)');
   if(!(await c.query("SELECT 1 FROM app_users WHERE role='admin' AND enabled LIMIT 1")).rowCount)fail('系统尚未初始化',503);
   await c.query("DELETE FROM consumer_registration_challenges WHERE created_at<now()-interval '24 hours'");
   const counts=(await c.query(`SELECT
    count(*) FILTER(WHERE created_at>now()-interval '1 hour')::int AS hourly,
    count(*) FILTER(WHERE email=$1 AND created_at>now()-interval '1 minute')::int AS email_minute,
    count(*) FILTER(WHERE email=$1 AND created_at>now()-interval '10 minutes')::int AS email_ten_minutes,
    count(*) FILTER(WHERE email=$1 AND created_at>now()-interval '24 hours')::int AS email_day
    FROM consumer_registration_challenges WHERE created_at>now()-interval '24 hours'`,[email])).rows[0];
   if(counts.hourly>=60||counts.email_minute>=5||counts.email_ten_minutes>=10||counts.email_day>=15)fail('发送次数过多，请稍后重试',429);
   await c.query("INSERT INTO consumer_registration_challenges(id,email,code_hash,expires_at) VALUES($1,$2,$3,now()+interval '10 minutes')",[id,email,codeHash(cfg.secret,id,email,code,purpose)]);
   await c.query('COMMIT');
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
  try{
   // Unknown/unverified accounts receive the same response and consume the same quota, but no email.
   const eligible=purpose!=='login'||(await pool.query("SELECT 1 FROM app_users u JOIN consumer_registrations r ON r.user_id=u.id WHERE u.username=$1 AND u.enabled AND u.role='owner'",[email])).rowCount>0;
   if(eligible){await deliver(cfg,email,id,code,input.locale,purpose);await pool.query('UPDATE consumer_registration_challenges SET delivered=true WHERE id=$1',[id])}
  }catch(_){fail('邮件服务未确认发送，请稍后重试',503)}
  return {challengeId:id,expiresIn:600};
 }
 async function consumeChallenge(c,cfg,id,email,code,purpose){
  const status=purpose==='login'?401:400;
  const row=(await c.query("SELECT email,code_hash,attempts,used_at,delivered,expires_at>now() AS valid FROM consumer_registration_challenges WHERE id=$1 FOR UPDATE",[id])).rows[0];
  if(!row||row.email!==email||row.used_at||!row.delivered||!row.valid||row.attempts>=5)fail('验证码无效或已过期',status);
  if(!timingSafeEqual(Buffer.from(row.code_hash,'hex'),Buffer.from(codeHash(cfg.secret,id,email,code,purpose),'hex'))){
   await c.query('UPDATE consumer_registration_challenges SET attempts=attempts+1 WHERE id=$1',[id]);await c.query('COMMIT');fail('验证码无效或已过期',status);
  }
  await c.query('UPDATE consumer_registration_challenges SET used_at=now() WHERE id=$1',[id]);
 }
 async function verify(input){
  const cfg=getConfig();if(!cfg)fail('消费者注册暂未开放',503);
  const email=emailOf(input.email),id=input.challengeId,code=input.code,password=input.password;
  if(!isUuidv7(id)||typeof code!=='string'||!/^\d{6}$/.test(code)||typeof password!=='string'||password.length<8||password.length>20||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password))fail('验证码或密码格式无效');
  const c=await pool.connect();
  try{
   await c.query('BEGIN');
   await consumeChallenge(c,cfg,id,email,code,'registration');
   await c.query('SELECT pg_advisory_xact_lock(912603321)');
   if(!(await c.query("SELECT 1 FROM app_users WHERE role='admin' AND enabled LIMIT 1")).rowCount)fail('系统尚未初始化',503);
   const salt=randomBytes(16).toString('hex'),hash=await passwordHash(password,salt),uid=uuidv7();
   const inserted=(await c.query("INSERT INTO app_users(id,username,password_salt,password_hash,role) VALUES($1,$2,$3,$4,'owner') ON CONFLICT(username) DO NOTHING RETURNING id",[uid,email,salt,hash])).rows[0];
   if(!inserted){await c.query('COMMIT');fail('该邮箱已有账号，请登录或联系支持',409)}
   await c.query('INSERT INTO consumer_registrations(user_id) VALUES($1)',[uid]);
   await c.query('INSERT INTO audit_log(actor,action,target,after_json) VALUES($1,$2,$3,$4)',['self-registration','consumer.register','accounts/'+uid,JSON.stringify({role:'owner',emailVerified:true})]);
   await c.query('COMMIT');return {ok:true};
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
 }
 async function loginVerify(input){
  const cfg=getConfig();if(!cfg)fail('验证码登录暂未开放',503);
  const email=emailOf(input.email),id=input.challengeId,code=input.code;
  if(!isUuidv7(id)||typeof code!=='string'||!/^\d{6}$/.test(code))fail('验证码无效或已过期',401);
  const c=await pool.connect();
  try{
   await c.query('BEGIN');
   await consumeChallenge(c,cfg,id,email,code,'login');
   const user=(await c.query("SELECT u.id,u.username,u.role FROM app_users u JOIN consumer_registrations r ON r.user_id=u.id WHERE u.username=$1 AND u.enabled AND u.role='owner' FOR UPDATE OF u",[email])).rows[0];
   if(!user){await c.query('COMMIT');fail('验证码无效或已过期',401)}
   const token=randomBytes(32).toString('base64url');
   await c.query("INSERT INTO app_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '12 hours')",[createHash('sha256').update(token).digest('hex'),user.id]);
   await c.query('INSERT INTO audit_log(actor,action,target,after_json) VALUES($1,$2,$3,$4)',[user.username,'consumer.login','accounts/'+user.id,JSON.stringify({method:'email_code'})]);
   await c.query('COMMIT');
   return {token,user:{username:user.username,role:user.role}};
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
 }
 return {ready,start:input=>start(input,'registration'),verify,loginStart:input=>start(input,'login'),loginVerify};
}
module.exports={createConsumerRegistration,emailOf,codeHash,config,sendCode};
