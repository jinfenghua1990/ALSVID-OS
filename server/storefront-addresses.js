'use strict';
const { createPool } = require('./db-pool');
const { isUuidv7, uuidv7 } = require('./uuidv7');

function fail(message, statusCode = 400) { throw Object.assign(Error(message), { statusCode }); }

function field(value, name, max, required = false) {
  if (value == null) value = '';
  if (typeof value !== 'string' || value.length > max) fail(`${name}无效`);
  const result = value.trim();
  if (required && !result) fail(`${name}必填`);
  return result;
}

function validateAddress(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('地址资料无效');
  const countryCode = field(input.countryCode, '国家代码', 2, true).toUpperCase();
  if (!/^[A-Z]{2}$/.test(countryCode)) fail('国家代码无效');
  const addressType = input.addressType ?? 'both';
  if (!['shipping', 'billing', 'both'].includes(addressType)) fail('地址用途无效');
  if (typeof input.isDefault !== 'boolean') fail('默认地址设置无效');
  return {
    label: field(input.label, '地址名称', 80),
    recipientName: field(input.recipientName, '收件人', 120, true),
    company: field(input.company, '公司名称', 160),
    vatId: field(input.vatId, 'VAT ID', 80),
    phone: field(input.phone, '电话', 80),
    countryCode,
    postalCode: field(input.postalCode, '邮政编码', 32),
    region: field(input.region, '州/省/地区', 120),
    city: field(input.city, '城市', 120, true),
    addressLine1: field(input.addressLine1, '地址', 240, true),
    addressLine2: field(input.addressLine2, '地址补充', 240),
    addressType,
    isDefault: input.isDefault,
  };
}

function createStorefrontAddresses(url) {
  const pool = createPool(url, { max: 2, connectionTimeoutMillis: 10000 });
  async function owner(c, userId, lock = false) {
    const row = (await c.query(`SELECT entity_uuid FROM app_users WHERE id=$1 AND role='owner' AND enabled FOR ${lock ? 'UPDATE' : 'SHARE'}`, [userId])).rows[0];
    if (!row) fail('车主账号不可用', 403);
    return row.entity_uuid;
  }
  const fields = `id,label,recipient_name AS "recipientName",company,vat_id AS "vatId",phone,
    country_code AS "countryCode",postal_code AS "postalCode",region,city,address_line1 AS "addressLine1",
    address_line2 AS "addressLine2",address_type AS "addressType",is_default AS "isDefault",
    created_at AS "createdAt",updated_at AS "updatedAt"`;
  async function transaction(user, fn) {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const uid = await owner(c, user?.id, true);
      const result = await fn(c, uid);
      await c.query('COMMIT');
      return result;
    } catch (error) {
      await c.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { c.release(); }
  }
  async function selectDefault(c, uid, addressId) {
    await c.query('UPDATE consumer_addresses SET is_default=false WHERE owner_user_uuid=$1 AND id<>$2 AND is_default', [uid, addressId]);
  }
  return {
    async list(user) {
      const c = await pool.connect();
      try {
        const uid = await owner(c, user?.id);
        return (await c.query(`SELECT ${fields} FROM consumer_addresses WHERE owner_user_uuid=$1 ORDER BY is_default DESC,updated_at DESC,id`, [uid])).rows;
      } finally { c.release(); }
    },
    async create(user, input) {
      const value = validateAddress(input);
      return transaction(user, async (c, uid) => {
        const id = uuidv7();
        if (value.isDefault) await selectDefault(c, uid, id);
        return (await c.query(`INSERT INTO consumer_addresses
          (id,owner_user_uuid,label,recipient_name,company,vat_id,phone,country_code,postal_code,region,city,address_line1,address_line2,address_type,is_default)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING ${fields}`,
        [id,uid,value.label,value.recipientName,value.company,value.vatId,value.phone,value.countryCode,value.postalCode,value.region,value.city,value.addressLine1,value.addressLine2,value.addressType,value.isDefault])).rows[0];
      });
    },
    async update(user, id, input) {
      if (!isUuidv7(id)) fail('地址不存在', 404);
      const value = validateAddress(input);
      return transaction(user, async (c, uid) => {
        if (value.isDefault) await selectDefault(c, uid, id);
        const row = (await c.query(`UPDATE consumer_addresses SET label=$3,recipient_name=$4,company=$5,vat_id=$6,phone=$7,
          country_code=$8,postal_code=$9,region=$10,city=$11,address_line1=$12,address_line2=$13,address_type=$14,is_default=$15,updated_at=now()
          WHERE id=$1 AND owner_user_uuid=$2 RETURNING ${fields}`,
        [id,uid,value.label,value.recipientName,value.company,value.vatId,value.phone,value.countryCode,value.postalCode,value.region,value.city,value.addressLine1,value.addressLine2,value.addressType,value.isDefault])).rows[0];
        if (!row) fail('地址不存在', 404);
        return row;
      });
    },
    async remove(user, id) {
      if (!isUuidv7(id)) fail('地址不存在', 404);
      return transaction(user, async (c, uid) => {
        const result = await c.query('DELETE FROM consumer_addresses WHERE id=$1 AND owner_user_uuid=$2', [id,uid]);
        if (!result.rowCount) fail('地址不存在', 404);
        return { id, deleted: true };
      });
    },
    close: () => pool.end(),
  };
}

function registerStorefrontAddressRoutes(app, store) {
  const route = async (reply, action) => {
    reply.header('Cache-Control', 'no-store');
    if (!store) return reply.code(503).send({ error: '地址簿服务不可用' });
    try { return await action(); }
    catch (error) { return reply.code(error.statusCode || 500).send({ error: error.statusCode ? error.message : '地址操作失败，请重试' }); }
  };
  app.get('/api/portal/consumer/addresses', { config: { portalRoles: ['owner'] } }, (req, reply) => route(reply, () => store.list(req.user)));
  app.post('/api/portal/consumer/addresses', { config: { portalRoles: ['owner'] }, bodyLimit: 8192 }, (req, reply) => route(reply, async () => reply.code(201).send(await store.create(req.user, req.body))));
  app.put('/api/portal/consumer/addresses/:id', { config: { portalRoles: ['owner'] }, bodyLimit: 8192 }, (req, reply) => route(reply, () => store.update(req.user, req.params.id, req.body)));
  app.delete('/api/portal/consumer/addresses/:id', { config: { portalRoles: ['owner'] } }, (req, reply) => route(reply, () => store.remove(req.user, req.params.id)));
}

module.exports = { createStorefrontAddresses, registerStorefrontAddressRoutes, validateAddress };
