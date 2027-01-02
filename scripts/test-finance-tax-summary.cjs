'use strict';
// Synthetic PostgreSQL exercise; requires @electric-sql/pglite on NODE_PATH.
// No external database or production credentials.
const { PGlite } = require('@electric-sql/pglite');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { TAX_SUMMARY_SQL } = require('../apps/admin-api/finance-reports');

test('VAT document summary separates sales, procurement, other, currency and period', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    CREATE TABLE finance_documents (id integer PRIMARY KEY, document_type text, currency char(3), issue_date date, status text);
    CREATE TABLE finance_document_lines (document_id integer REFERENCES finance_documents(id), net_amount numeric(20,6), tax_amount numeric(20,6));
    INSERT INTO finance_documents VALUES
      (1,'CUSTOMER_INVOICE','EUR','2027-01-02','POSTED'),
      (2,'CUSTOMER_INVOICE','EUR','2027-01-02','POSTED'),
      (3,'SUPPLIER_INVOICE','EUR','2027-01-02','POSTED'),
      (4,'CUSTOMER_CREDIT_NOTE','EUR','2027-01-03','POSTED'),
      (5,'SUPPLIER_CREDIT_NOTE','EUR','2027-01-03','POSTED'),
      (6,'DEBIT_NOTE','EUR','2027-01-03','POSTED'),
      (7,'OTHER','EUR','2027-01-03','POSTED'),
      (8,'CUSTOMER_INVOICE','EUR','2027-01-02','DRAFT'),
      (9,'SUPPLIER_INVOICE','EUR','2027-01-02','VOIDED'),
      (10,'CUSTOMER_INVOICE','USD','2027-01-02','POSTED'),
      (11,'SUPPLIER_INVOICE','EUR','2026-12-31','POSTED');
    INSERT INTO finance_document_lines VALUES
      (1,60,11.4),(1,40,7.6),
      (2,50000,0),(3,80,15.2),(4,10,1.9),(5,5,0.95),
      (6,20,3.8),(7,1,0.01),(8,1000,190),(9,1000,190),
      (10,110,0),(11,10,1.9);
  `);
  const { rows } = await db.query(TAX_SUMMARY_SQL);
  assert.equal(rows.length,3);
  const eur=rows.find(r=>r.month==='2027-01'&&r.currency==='EUR');
  const fields=['salesNet','salesTax','salesDocs','purchaseNet','purchaseTax','purchaseDocs','otherNet','otherTax','otherDocs','docs'];
  assert.deepEqual(fields.map(k=>Number(eur[k])),[50090,17.1,3,75,14.25,2,21,3.81,2,7]);
  const usd=rows.find(r=>r.currency==='USD');
  assert.equal(Number(usd.salesNet),110);
  assert.equal(Number(usd.salesTax),0);
  assert.equal(usd.purchaseDocs,0);
  const prev=rows.find(r=>r.month==='2026-12');
  assert.equal(Number(prev.purchaseTax),1.9);
  assert.equal(prev.salesDocs,0);
});
