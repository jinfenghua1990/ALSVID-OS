'use strict';
// Standalone SQL exercise with synthetic rows. Expects @electric-sql/pglite on NODE_PATH.
// No connection string or external database. Run in its own Node process.
const { PGlite } = require('@electric-sql/pglite');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { uuidv7 } = require('../apps/admin-api/uuidv7');
const { assertReserved, settlementInput } = require('../apps/admin-api/payment-safety');

test('multi-warehouse estimate → immutable quote → acceptance → allocation → settlement', async t => {
 const db = new PGlite();
 t.after(()=>db.close());
 const c = {release(){},async query(sql,args) {
   const result = await db.query(sql,args);
   return {rows:result.rows,rowCount:result.rows.length||result.affectedRows};
 }};
 const pool = require('../apps/admin-api/db-pool');
 const original = pool.createPool;
 pool.createPool = () => ({connect:async()=>c});
 const { createStorefrontOrders } = require('../apps/admin-api/storefront-orders');
 const store = createStorefrontOrders();
 pool.createPool = original;
 // Migration 204 was deleted on 2027-01-02 (a file in migrations/ changes the
 // CX23 approved-schema hash and blocks deploy). This synthetic test adds the
 // shipping_snapshot column inline instead of reading a migration file.
 const migration = name => fs.readFileSync(
   path.join(__dirname,'../apps/admin-api/migrations',name+'.sql'),'utf8');
 const addShippingSnapshotColumn = `
   ALTER TABLE alsvid_v2.storefront_order_quotes
     ADD COLUMN shipping_snapshot jsonb,
     ADD CONSTRAINT storefront_quote_shipping_snapshot_valid CHECK (
       shipping_snapshot IS NULL OR (
         jsonb_typeof(shipping_snapshot)='object'
         AND shipping_snapshot ?& ARRAY['version','items','groups','amountMinor','destination','currency']
         AND shipping_snapshot->>'version'='1'
         AND jsonb_typeof(shipping_snapshot->'items')='array'
         AND jsonb_array_length(shipping_snapshot->'items') BETWEEN 1 AND 50
         AND jsonb_typeof(shipping_snapshot->'groups')='array'
         AND jsonb_array_length(shipping_snapshot->'groups') BETWEEN 1 AND 50
         AND (shipping_snapshot->>'amountMinor')::bigint=shipping_minor
       ) IS TRUE
     );`;
 // Minimal dependencies for the real quote and shipping migrations.
 await db.exec(`
 CREATE SCHEMA alsvid_v2;
 SET search_path=alsvid_v2, public;
 CREATE FUNCTION generate_uuid_v7() RETURNS uuid LANGUAGE sql AS $$
   SELECT overlay(gen_random_uuid()::text placing '7' from 15 for 1)::uuid $$;
 CREATE TABLE app_users(id text,entity_uuid uuid PRIMARY KEY DEFAULT generate_uuid_v7(),role text,enabled boolean);
 CREATE TABLE storefront_orders(id uuid PRIMARY KEY,status text CONSTRAINT storefront_orders_status_check CHECK(status='submitted'),
   owner_user_uuid uuid,items jsonb,delivery jsonb,currency text,subtotal_minor bigint);
 CREATE TABLE warehouses(id text PRIMARY KEY,entity_uuid uuid DEFAULT generate_uuid_v7(),kind text,status text,business_types jsonb);
 CREATE TABLE products(entity_uuid uuid PRIMARY KEY,kind text,status text);
 CREATE TABLE skus(entity_uuid uuid PRIMARY KEY,code text,disabled boolean,product_uuid uuid);
 CREATE TABLE storefront_order_items(id uuid PRIMARY KEY,order_id uuid,sku_uuid uuid,quantity int);
 CREATE TABLE warehouse_stock(sku_uuid uuid,warehouse_uuid uuid,quantity int);
 CREATE TABLE inventory_ledger(sku_uuid uuid,warehouse_uuid uuid,quantity_delta int);
 CREATE TABLE inventory_reservations(id uuid DEFAULT generate_uuid_v7(),sku_uuid uuid,warehouse_uuid uuid,quantity int,source_type text,
   source_id text,storefront_order_item_uuid uuid GENERATED ALWAYS AS (source_id::uuid) STORED,created_by text,note text,status text DEFAULT 'reserved',
   released_by text,released_at timestamptz);
 CREATE VIEW inventory_available_balances AS SELECT l.sku_uuid,l.warehouse_uuid,l.quantity_delta AS on_hand_quantity,
   l.quantity_delta-COALESCE((SELECT SUM(r.quantity) FROM inventory_reservations r WHERE r.sku_uuid=l.sku_uuid AND r.warehouse_uuid=l.warehouse_uuid AND r.status='reserved'),0) AS available_quantity FROM inventory_ledger l;
 CREATE TABLE storefront_order_allocations(item_id uuid PRIMARY KEY,warehouse_uuid uuid,reservation_id uuid);
 CREATE TABLE audit_log(actor text,action text,target text,after_json jsonb);
 CREATE TABLE payment_intents(id uuid PRIMARY KEY,order_id uuid,status text,provider text,amount_minor bigint,confirmed_at timestamptz);
 CREATE TABLE storefront_order_cancellations(order_id uuid,reason text,cancelled_by text);
 INSERT INTO app_users(id,role,enabled) VALUES('customer','owner',true);
 INSERT INTO warehouses(id,kind,status,business_types) VALUES('A','海外仓','启用','["B2C"]'),('B','海外仓','启用','["B2C"]');
 `);
 for (const name of ['041_storefront_order_quotes','043_storefront_manual_payments','186_shipping_rate_templates']) await db.exec(migration(name));
 const id=uuidv7(), user={id:'customer'};
 const items=['bike','part'].map(sku=>({sku,skuUuid:uuidv7(),currency:'EUR',unitPrice:'10.00',quantity:1}));
 const routes=items.map((_,i)=>({itemId:uuidv7(),warehouseId:i?'B':'A',method:'standard'}));
 await c.query(`INSERT INTO storefront_orders SELECT $1,'submitted',entity_uuid,$2::jsonb,'{"country":"Germany","postalCode":"10115"}','EUR',2000 FROM app_users`,[id,JSON.stringify(items)]);
 for(const [index,item] of items.entries()){
   const route=routes[index];
   await c.query("INSERT INTO products VALUES($1,$2,'启用')",[item.skuUuid,index?'part':'vehicle']);
   await c.query('INSERT INTO skus VALUES($1,$2,false,$1)',[item.skuUuid,item.sku]);
   await c.query('INSERT INTO storefront_order_items VALUES($1,$2,$3,1)',[route.itemId,id,item.skuUuid]);
   await c.query('INSERT INTO warehouse_stock SELECT $1,entity_uuid,2 FROM warehouses',[item.skuUuid]);
   await c.query('INSERT INTO inventory_ledger SELECT $1,entity_uuid,2 FROM warehouses',[item.skuUuid]);
   const config={name:'Standard',warehouseId:route.warehouseId,method:route.method,currency:'EUR',country:'DE',enabled:true,priority:1,mode:'fixed',rateMinor:index?400:300};
   await c.query('INSERT INTO shipping_rate_template_versions(id,revision,warehouse_id,config) VALUES($1,1,$2,$3)',[uuidv7(),route.warehouseId,JSON.stringify(config)]);
 }
 const estimate=await store.estimateShipping(id,{items:routes});
 assert.equal(estimate.amountMinor,700);
 assert.equal(estimate.groups.length,2);
 assert.equal((await store.estimateShipping(id,{items:routes.map(x=>({...x,warehouseId:'A'}))})).amountMinor,300);
 const input={id:uuidv7(),expectedRevision:0,tax:'1',shipping:'7',shippingMode:'template',estimate};
 await assert.rejects(store.quote(id,input),/迁移 204/);
 await db.exec(addShippingSnapshotColumn);
 await assert.rejects(store.quote(id,{...input,shipping:'0'}),/重新测算/);
 await db.exec("INSERT INTO shipping_rate_template_versions(id,revision,warehouse_id,config) SELECT id,2,warehouse_id,config FROM shipping_rate_template_versions WHERE warehouse_id='A'");
 await assert.rejects(store.quote(id,input),/重新测算/);
 input.estimate=await store.estimateShipping(id,{items:routes});
 const quote=await store.quote(id,input);
 assert.equal(String(quote.totalMinor),'2800');
 assert.deepEqual(await store.quote(id,input),quote);
 await assert.rejects(c.query('UPDATE storefront_order_quotes SET shipping_snapshot=NULL'),/immutable/);
 await db.exec("UPDATE warehouse_stock SET quantity=0");
 await assert.rejects(store.respond(user,id,{quoteId:quote.id,decision:'accept'}),/库存不足/);
 await db.exec("UPDATE warehouse_stock SET quantity=2");
 await store.respond(user,id,{quoteId:quote.id,decision:'accept'});
 await assert.rejects(store.allocate(id,{items:routes.map(x=>({...x,warehouseId:'A'}))}),/一致/);
 await db.exec("UPDATE inventory_ledger SET quantity_delta=0 WHERE warehouse_uuid=(SELECT entity_uuid FROM warehouses WHERE id='B')");
 await assert.rejects(store.allocate(id,{items:routes}),/账本/);
 assert.equal((await c.query('SELECT * FROM inventory_reservations')).rows.length,0);
 await db.exec('UPDATE inventory_ledger SET quantity_delta=2');
 await store.allocate(id,{items:routes});
 await store.allocate(id,{items:routes});
 assert.equal((await c.query('SELECT * FROM inventory_reservations')).rows.length,2);
 await assertReserved(c,id);
 const intent={id:uuidv7(),amount_minor:2800,confirmed_at:new Date()};
 await c.query("INSERT INTO payment_intents VALUES($1,$2,'pending','stripe',2800,$3)",[intent.id,id,intent.confirmed_at]);
 await assert.rejects(store.cancel(id,{reason:'cancel'}),/线上支付/);
 const payment=settlementInput('stripe',intent);
 await assert.rejects(store.recordPayment(id,payment),/线上支付/);
 await db.exec("UPDATE payment_intents SET status='succeeded'");
 await assert.rejects(store.recordPayment(id,{...payment,amount:'20.00'}),/线上支付/);
 assert.equal((await store.recordPayment(id,payment)).status,'paid');
 assert.equal((await store.recordPayment(id,payment)).status,'paid');
 assert.equal((await c.query('SELECT * FROM storefront_order_payments')).rows.length,1);
 await assert.rejects(store.reversePayment(id,intent.id,{id:uuidv7(),reason:'reverse'}),/退款流程/);
 assert.equal((await store.cancel(id,{reason:'customer request'})).status,'cancelled');
 assert.equal((await c.query("SELECT * FROM inventory_reservations WHERE status='released'")).rows.length,2);
 assert.equal((await c.query('SELECT * FROM storefront_order_payments')).rows.length,1);
});
