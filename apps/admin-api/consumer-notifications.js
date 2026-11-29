'use strict';
const { createPool } = require('./db-pool');
const { isUuidv7 } = require('./uuidv7');

function fail(message, statusCode = 400) { throw Object.assign(Error(message), { statusCode }); }

function createConsumerNotifications(url) {
  const pool = createPool(url, { max: 2, connectionTimeoutMillis: 10000 });
  async function owner(c, userId) {
    const row = (await c.query("SELECT entity_uuid FROM app_users WHERE id=$1 AND role='owner' AND enabled FOR SHARE", [userId])).rows[0];
    if (!row) fail('车主账号不可用', 403);
    return row.entity_uuid;
  }
  return {
    async list(user, page = 1) {
      if (!Number.isSafeInteger(page) || page < 1 || page > 10000) fail('页码无效');
      const c = await pool.connect();
      try {
        const uid = await owner(c, user.id);
        const items = (await c.query(`SELECT id,event_type AS "eventType",reference_id AS "referenceId",
          previous_status AS "previousStatus",current_status AS "currentStatus",created_at AS "createdAt",read_at AS "readAt"
          FROM consumer_notifications WHERE owner_user_uuid=$1
          ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET $2`, [uid, (page - 1) * 50])).rows;
        const unreadCount = Number((await c.query('SELECT count(*)::int AS n FROM consumer_notifications WHERE owner_user_uuid=$1 AND read_at IS NULL', [uid])).rows[0].n);
        return { items: items.slice(0, 50), hasMore: items.length > 50, unreadCount };
      } finally { c.release(); }
    },
    async markRead(user, id) {
      if (!isUuidv7(id)) fail('通知不存在', 404);
      const c = await pool.connect();
      try {
        const uid = await owner(c, user.id);
        const row = (await c.query(`UPDATE consumer_notifications SET read_at=COALESCE(read_at,now())
          WHERE id=$1 AND owner_user_uuid=$2 RETURNING id,read_at AS "readAt"`, [id, uid])).rows[0];
        if (!row) fail('通知不存在', 404);
        return row;
      } finally { c.release(); }
    },
    async markAllRead(user) {
      const c = await pool.connect();
      try {
        const uid = await owner(c, user.id);
        const result = await c.query('UPDATE consumer_notifications SET read_at=now() WHERE owner_user_uuid=$1 AND read_at IS NULL', [uid]);
        return { updated: result.rowCount };
      } finally { c.release(); }
    },
    close: () => pool.end(),
  };
}

function registerConsumerNotificationRoutes(app, store) {
  const run = async (reply, handler) => {
    reply.header('Cache-Control', 'no-store');
    if (!store) return reply.code(503).send({ error: '通知服务不可用' });
    try { return await handler(); }
    catch (error) { return reply.code(error.statusCode || 500).send({ error: error.statusCode ? error.message : '通知操作失败' }); }
  };
  app.get('/api/portal/consumer/notifications', { config: { portalRoles: ['owner'] } }, (req, reply) => run(reply, () => store.list(req.user, Number(req.query.page || 1))));
  app.post('/api/portal/consumer/notifications/read-all', { config: { portalRoles: ['owner'] } }, (req, reply) => run(reply, () => store.markAllRead(req.user)));
  app.patch('/api/portal/consumer/notifications/:id/read', { config: { portalRoles: ['owner'] } }, (req, reply) => run(reply, () => store.markRead(req.user, req.params.id)));
}

module.exports = { createConsumerNotifications, registerConsumerNotificationRoutes };
