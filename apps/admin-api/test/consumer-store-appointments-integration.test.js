'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {Pool}=require('pg');
const {createAuth}=require('../auth');
const {createPortalStore}=require('../portal');
const {createStoreAppointments}=require('../store-appointments');
const {uuidv7}=require('../uuidv7');
const {assertIsolatedTestDatabase}=require('./test-database');

test('owner can claim only matching-email guest appointments and cancel owned bookings',{skip:!process.env.TEST_DATABASE_URL||process.env.ALSVID_TEST_MODE!=='1'},async()=>{
 const url=assertIsolatedTestDatabase().toString(),pool=new Pool({connectionString:url,options:'-c search_path=alsvid_v2'}),auth=createAuth(url),portal=createPortalStore(url),store=createStoreAppointments(url);
 try{
  const suffix=uuidv7().slice(-12),ownerEmail=`appointment-${suffix}@example.test`,otherEmail=`other-${suffix}@example.test`;
  const owner=await auth.createPortalUser({username:ownerEmail,password:'password123',role:'owner',reviewNote:'verified'},'test');
  const other=await auth.createPortalUser({username:otherEmail,password:'password123',role:'owner',reviewNote:'verified'},'test');
  await pool.query('INSERT INTO consumer_registrations(user_id) VALUES($1),($2)',[owner.id,other.id]);
  owner.entity_uuid=(await pool.query('SELECT entity_uuid FROM app_users WHERE id=$1',[owner.id])).rows[0].entity_uuid;
  const dealer=await auth.createPortalUser({username:`dealer-${suffix}`,password:'password123',role:'dealer',reviewNote:'verified'},'test');
  const company=(await portal.saveCompany({name:`Appointment ${suffix}`})).after;
  await portal.assignCompany(dealer.id,{companyId:company.id,expectedCompanyId:null,reason:'verified'});
  const membership=await portal.dealerCenterProfile(dealer),locationId=uuidv7();
  await pool.query("INSERT INTO public_locations(id,name,country_code,city,address,sales,approved_for_publication,authorization_active) VALUES($1,'Consumer appointment test','DE','Berlin','Test street',true,true,true)",[locationId]);
  await pool.query('INSERT INTO test_ride_location_authorizations(location_id,dealer_company_id,partner_active,dealer_authorized,test_ride_authorized) VALUES($1,$2,true,true,true)',[locationId,company.id]);
  const startsAt=new Date(Date.now()+86400000),endsAt=new Date(startsAt.getTime()+1800000);
  const slot=await store.createSlot({locationId,startsAt:startsAt.toISOString(),endsAt:endsAt.toISOString(),capacity:3,membershipId:membership.id},dealer);
  const booking=(email)=>({id:uuidv7(),slotId:slot.id,purpose:'test_ride',name:'Test owner',email,locale:'en',model:'A1',consent:true,token:'ab'.repeat(32)});
  const claimable=booking(ownerEmail),unmatched=booking('unmatched@example.test');
  await store.book(claimable);await store.book(unmatched);
  const claimed=await store.claim(owner,claimable.id,claimable.token);
  assert.equal(claimed.id,claimable.id);assert.equal((await store.ownerList(owner)).length,1);assert.equal((await store.ownerList(other)).length,0);
  await assert.rejects(store.lookup({id:claimable.id,token:claimable.token}),{statusCode:404});
  await assert.rejects(store.claim(owner,unmatched.id,unmatched.token),{statusCode:404});
  await assert.rejects(store.claim(other,claimable.id,claimable.token),{statusCode:404});
  const cancelled=await store.cancelForOwner(owner,claimable.id,claimed.version);
  assert.equal(cancelled.status,'cancelled');assert.equal((await store.ownerList(owner))[0].status,'cancelled');
  await assert.rejects(store.cancelForOwner(owner,claimable.id,claimed.version),{statusCode:409});
  const row=(await pool.query('SELECT owner_user_uuid,token_hash FROM store_appointments WHERE id=$1',[claimable.id])).rows[0];
  assert.equal(row.owner_user_uuid,owner.entity_uuid);assert.equal(row.token_hash,null);
 }finally{await Promise.all([pool.end(),auth.close(),portal.close(),store.close()])}
});
