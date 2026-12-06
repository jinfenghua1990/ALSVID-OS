'use strict';
const { isUuidv7 } = require('./uuidv7');

const PAGE_SIZE = 50, DETAIL_LIMIT = 100;
function fail(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode }); }

// Read existing owner accounts and their explicitly linked business records. No copied customer master data.
const owner = "FROM app_users u JOIN consumer_registrations c ON c.user_id=u.id WHERE u.role='owner'";
const fields = `u.id,u.entity_uuid AS "entityUuid",u.username AS email,u.enabled,u.created_at AS "registeredAt",
  c.email_verified_at AS "emailVerifiedAt"`;
const projection = `p.*,a.recipient_name AS name,a.phone,a.country_code AS country,a.city,
  greatest(l.created_at,s.created_at) AS "lastLoginAt",
  CASE WHEN l.created_at IS NOT NULL AND (s.created_at IS NULL OR l.created_at>=s.created_at) THEN l.method END AS "lastLoginMethod",
  (SELECT count(*)::int FROM storefront_orders o WHERE o.owner_user_uuid=p."entityUuid") AS "orderCount",
  (SELECT count(*)::int FROM portal_vehicle_access v WHERE v.user_id=p.id AND v.role='owner' AND v.revoked_at IS NULL) AS "vehicleCount",
  (SELECT count(*)::int FROM store_appointments b WHERE b.owner_user_uuid=p."entityUuid") AS "appointmentCount",
  (SELECT count(*)::int FROM portal_service_requests r WHERE r.user_id=p.id) AS "serviceCount"`;
const joins = `
  LEFT JOIN LATERAL (SELECT recipient_name,phone,country_code,city FROM consumer_addresses WHERE owner_user_uuid=p."entityUuid" ORDER BY is_default DESC,updated_at DESC,id DESC LIMIT 1) a ON true
  LEFT JOIN LATERAL (SELECT created_at,after_json->>'method' AS method FROM audit_log WHERE action='consumer.login' AND target='accounts/'||p.id ORDER BY created_at DESC,id DESC LIMIT 1) l ON true
  LEFT JOIN LATERAL (SELECT max(created_at) AS created_at FROM app_sessions WHERE user_id=p.id) s ON true`;

function listParameters(input = {}) {
  const page = Number(input.page || 1), q = typeof input.q === 'string' ? input.q.trim().toLowerCase() : '';
  const status = input.status || 'all';
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || q.length > 254 || !['all','enabled','disabled'].includes(status)) fail('筛选条件无效');
  return {page,q,status};
}

function createConsumerManagementStore(pool) {
  async function profile(id) {
    if (!isUuidv7(id)) fail('消费者账号不存在', 404);
    const row = (await pool.query(`WITH p AS (SELECT ${fields} ${owner} AND u.id=$1)
      SELECT ${projection} FROM p ${joins}`, [id])).rows[0];
    if (!row) fail('消费者账号不存在', 404);
    return row;
  }
  return {
    async list(input) {
      const {page,q,status}=listParameters(input);
      const filter = ` AND ($2='all' OR u.enabled=($2='enabled'))
        AND ($1='' OR strpos(lower(u.username),$1)>0 OR EXISTS (
          SELECT 1 FROM consumer_addresses a WHERE a.owner_user_uuid=u.entity_uuid
            AND (strpos(lower(a.recipient_name),$1)>0 OR strpos(lower(a.phone),$1)>0)
        ))`;
      const [counts,result] = await Promise.all([
        pool.query(`SELECT count(*)::int AS total,count(*) FILTER (WHERE u.enabled)::int AS enabled,
          count(*) FILTER (WHERE u.created_at>now()-interval '24 hours')::int AS "newToday",
          (SELECT count(*)::int ${owner} ${filter}) AS filtered ${owner}`,[q,status]),
        pool.query(`WITH p AS (SELECT ${fields} ${owner} ${filter}
          ORDER BY u.created_at DESC,u.id DESC LIMIT ${PAGE_SIZE} OFFSET $3)
          SELECT ${projection} FROM p ${joins} ORDER BY p."registeredAt" DESC,p.id DESC`,[q,status,(page-1)*PAGE_SIZE]),
      ]);
      return {items:result.rows,stats:counts.rows[0],page,pageSize:PAGE_SIZE};
    },
    async detail(id) {
      const account=await profile(id), uid=account.entityUuid;
      // Never infer ownership from a matching email, VIN string, or unclaimed guest order.
      const queries = [
        ['addresses',`SELECT id,label,recipient_name AS name,phone,country_code AS country,postal_code AS "postalCode",region,city,address_line1 AS "addressLine1",address_line2 AS "addressLine2",address_type AS "addressType",is_default AS "isDefault" FROM consumer_addresses WHERE owner_user_uuid=$1 ORDER BY is_default DESC,updated_at DESC,id DESC`,uid],
        ['orders',`SELECT id,status,currency,subtotal_minor::text AS "subtotalMinor",created_at AS "createdAt" FROM storefront_orders WHERE owner_user_uuid=$1 ORDER BY created_at DESC,id DESC`,uid],
        ['vehicles',`SELECT v.id,v.vin,v.model,v.produced_at AS "producedAt" FROM portal_vehicle_access a JOIN vins v ON v.id=a.vin_id WHERE a.user_id=$1 AND a.role='owner' AND a.revoked_at IS NULL ORDER BY v.vin`,id],
        ['vehicleRequests',`SELECT id,vin,status,created_at AS "createdAt",reviewed_at AS "reviewedAt" FROM portal_vehicle_requests WHERE user_id=$1 ORDER BY created_at DESC,id DESC`,id],
        ['appointments',`SELECT b.id,b.purpose,b.status,b.model,b.locale,l.name AS "locationName",s.starts_at AS "startsAt",b.created_at AS "createdAt" FROM store_appointments b JOIN test_ride_slots s ON s.id=b.slot_id JOIN public_locations l ON l.id=s.location_id WHERE b.owner_user_uuid=$1 ORDER BY b.created_at DESC,b.id DESC`,uid],
        ['services',`SELECT s.id,v.vin,s.description,s.status,s.reply_note AS "replyNote",s.created_at AS "createdAt",r.work_order_no AS "workOrderNo",r.status AS "repairStatus" FROM portal_service_requests s JOIN vins v ON v.id=s.vin_id LEFT JOIN repairs r ON r.id=s.repair_id WHERE s.user_id=$1 ORDER BY s.created_at DESC,s.id DESC`,id],
        ['notifications',`SELECT id,event_type AS "eventType",reference_id AS "referenceId",previous_status AS "previousStatus",current_status AS "currentStatus",created_at AS "createdAt",read_at AS "readAt" FROM consumer_notifications WHERE owner_user_uuid=$1 ORDER BY created_at DESC,id DESC`,uid],
      ];
      const records=await Promise.all(queries.map(async ([key,sql,value])=>[key,(await pool.query(sql+` LIMIT ${DETAIL_LIMIT}`,[value])).rows]));
      return {account,detailLimit:DETAIL_LIMIT,...Object.fromEntries(records)};
    },
    profile,
  };
}
function createConsumerManagement(url) { return createConsumerManagementStore(require('./db-pool').createPool(url,{max:2})); }
function registerConsumerManagementRoutes(app,store) {
  const run = async(req,reply,handler)=>{
    reply.header('Cache-Control','no-store');
    if(req.user?.role!=='admin')return reply.code(403).send({error:'仅管理员可管理消费者资料'});
    if(!store)return reply.code(503).send({error:'消费者管理服务不可用'});
    try{return await handler()}
    catch(error){return reply.code(error.statusCode||500).send({error:error.statusCode?error.message:'消费者资料读取失败'})}
  };
  app.get('/api/consumer-management/accounts',(req,reply)=>run(req,reply,()=>store.list(req.query)));
  app.get('/api/consumer-management/accounts/:id',(req,reply)=>run(req,reply,()=>store.detail(req.params.id)));
}
module.exports={createConsumerManagement,createConsumerManagementStore,registerConsumerManagementRoutes,listParameters};
