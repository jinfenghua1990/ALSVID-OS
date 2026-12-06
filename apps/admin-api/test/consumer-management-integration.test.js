'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {Pool}=require('pg');
const {createAuth}=require('../auth');
const {createConsumerManagementStore}=require('../consumer-management');
const {uuidv7}=require('../uuidv7');
const {assertIsolatedTestDatabase}=require('./test-database');

test('registered consumers appear automatically with real address, durable login history and isolated detail on PostgreSQL',{skip:!process.env.TEST_DATABASE_URL||process.env.ALSVID_TEST_MODE!=='1'},async()=>{
 const url=assertIsolatedTestDatabase().toString(),pool=new Pool({connectionString:url,options:'-c search_path=alsvid_v2'}),auth=createAuth(url);
 try{
  const marker=uuidv7().slice(-12),email='consumer-'+marker+'@example.test';
  const user=await auth.createPortalUser({username:email,password:'password123',role:'owner',reviewNote:'test'},'test');
  const legacy=await auth.createPortalUser({username:'legacy-'+marker+'@example.test',password:'password123',role:'owner',reviewNote:'test'},'test');
  const other=await auth.createPortalUser({username:'other-'+marker+'@example.test',password:'password123',role:'owner',reviewNote:'test'},'test');
  const [uid,otherUid]=await Promise.all([user,other].map(async u=>(await pool.query('SELECT entity_uuid FROM app_users WHERE id=$1',[u.id])).rows[0].entity_uuid));
  await pool.query('INSERT INTO consumer_registrations(user_id) VALUES($1),($2)',[user.id,other.id]);
  const address=(id,owner,name)=>pool.query("INSERT INTO consumer_addresses(id,owner_user_uuid,recipient_name,phone,country_code,city,address_line1,is_default) VALUES($1,$2,$3,'12345','DE','Berlin','Test street',true)",[id,owner,name]);
  await address(uuidv7(),uid,'Customer '+marker);await address(uuidv7(),otherUid,'Different');
  const session=await auth.login(email,'password123');assert.ok(session);await auth.logout(session.token);
  const store=createConsumerManagementStore(pool);
  const list=await store.list({q:marker,status:'all'});
  assert.equal(list.stats.filtered,2);assert.equal(list.items.length,2);assert.ok(!list.items.some(row=>row.id===legacy.id));
  const item=list.items.find(row=>row.id===user.id);
  assert.ok(item);assert.equal(item.email,email);assert.ok(item.emailVerifiedAt);assert.ok(item.lastLoginAt);assert.equal(item.lastLoginMethod,'password');
  assert.equal(item.name,'Customer '+marker);
  const detail=await store.detail(user.id);
  assert.equal(detail.account.id,user.id);assert.equal(detail.addresses.length,1);assert.equal(detail.addresses[0].name,'Customer '+marker);
  for(const key of ['orders','vehicles','vehicleRequests','appointments','services','notifications'])assert.deepEqual(detail[key],[]);
  await assert.rejects(store.detail(legacy.id),{statusCode:404});
  await auth.updateUser(user.id,{enabled:false},'test');
  const disabled=await store.list({q:marker,status:'disabled'});assert.equal(disabled.items.length,1);assert.equal(disabled.items[0].id,user.id);assert.equal(disabled.items[0].enabled,false);
 }finally{await Promise.all([pool.end(),auth.close()])}
});
