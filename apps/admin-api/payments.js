// 线上支付统一适配层（骨架版）
//
// 目标：业务代码只调用 createIntent / handleWebhook / refund / status 四个统一方法，
// 具体服务商（Stripe / PayPal / Apple Pay / Google Pay / Klarna / SEPA）只是适配器实现。
// 本文件先把接口、配置存储、状态机、回调幂等与订单联动全部搭好；适配器未接入时返回
// 明确的 NOT_IMPLEMENTED，绝不伪造支付成功，也不改变现有手动收款（bank_transfer/cash）流程。
//
// 安全约束：
// - 密钥只存服务端 payment_providers.config，接口层永不回显（只回 credential_hint 末 4 位）
// - Purchase 事件只能由服务端在回调确认后写入（沿用 traffic.recordPurchase）
// - webhook 按 provider + event_id 幂等，重复回调不重复入账
// - 订单状态推进沿用 storefront-orders 的 recordPayment（订单付清 → paid → Purchase 事件）

'use strict';

const { createLazyPool } = require('./db-pool.js');
const { isUuidv7 } = require('./uuidv7.js');
const { paymentAmount, settlementInput, assertReserved } = require('./payment-safety.js');
const { registerPaymentAdapters } = require('./adapters/payments');

const { getPool, setPool } = createLazyPool();

// 订单 store 由 index.js 创建后注入，避免循环依赖（storefront-orders 导出工厂而非实例）
let orderStore = null;
function setOrderStore(store) { orderStore = store; }

function fail(message, status = 400) { const error = new Error(message); error.statusCode = status; throw error; }

// 支付方式元数据：优先级对齐需求文档（P0 信用卡+PayPal / P1 Apple Pay+Google Pay / P2 Klarna+SEPA）
const PROVIDERS = [
  { provider: 'stripe', displayName: '信用卡 / 借记卡（Visa · Mastercard）', priority: 'P0', required: ['secretKey', 'webhookSecret'], optional: [], docs: 'Stripe 统一接入 Visa/Mastercard，Card Element 前端收集卡号不落本系统（PCI 合规）。' },
  { provider: 'paypal', displayName: 'PayPal', priority: 'P0', required: ['clientId', 'clientSecret'], optional: ['webhookId', 'environment'], docs: 'PayPal Checkout，回调以 IPN / Webhook 确认，支付成功以 PayPal 通知为准（environment 可填 sandbox/live）。' },
  { provider: 'apple_pay', displayName: 'Apple Pay', priority: 'P1', required: ['merchantId', 'paymentProcessingCertificate'], optional: ['gatewaySecretKey', 'gatewayWebhookSecret'], docs: '通常经 Stripe 等网关转发，需 Apple 商户注册与域名验证；留空网关密钥时自动复用 Stripe 配置。' },
  { provider: 'google_pay', displayName: 'Google Pay', priority: 'P1', required: ['merchantId', 'gateway'], optional: ['gatewaySecretKey', 'gatewayWebhookSecret'], docs: '通常经 Stripe 等网关转发，需 Google Pay 商户配置；留空网关密钥时自动复用 Stripe 配置。' },
  { provider: 'klarna', displayName: 'Klarna（先买后付）', priority: 'P2', required: ['username', 'password', 'region'], optional: ['webhookSecret', 'environment'], docs: '德国市场先买后付，需 Klarna 商户签约；region 填 eu/na/oc，environment 可选 sandbox/live。' },
  { provider: 'sepa', displayName: 'SEPA 直接借记', priority: 'P2', required: ['creditorId', 'iban'], optional: ['gatewaySecretKey', 'gatewayWebhookSecret'], docs: '欧元区银行直接借记，需债权人标识与 IBAN（经 Stripe SEPA 网关转发时自动复用 Stripe 配置）。' },
];

const SECRET_KEYS = new Set(['secretKey', 'webhookSecret', 'clientSecret', 'password', 'apiKey', 'token']);
const PROVIDER_IDS = new Set(PROVIDERS.map(item => item.provider));

// 适配器注册表：目前全部未实现。接入时在 adapters/ 下实现并以同一签名注册。
// 签名：createIntent({ orderId, amountMinor, currency, metadata, config }) -> { providerIntentId, clientSecret, status }
//       confirmWebhook({ payload, headers, config }) -> { eventId, eventType, providerIntentId, status, amountMinor, currency }
//       refund({ providerIntentId, amountMinor, currency, reason, config }) -> { refundId, status }
const ADAPTERS = Object.create(null); // provider -> { createIntent, confirmWebhook, refund }
function registerAdapter(provider, impl) {
  if (!PROVIDER_IDS.has(provider)) fail('未知支付方式', 404);
  if (!impl || typeof impl.createIntent !== 'function' || typeof impl.confirmWebhook !== 'function') fail('适配器接口不完整');
  ADAPTERS[provider] = impl;
}

function adapterStatus(provider) {
  if (!ADAPTERS[provider]) return 'NOT_IMPLEMENTED';
  return null; // 由调用方结合配置决定 READY / NOT_CONFIGURED
}

// ---------- 配置管理（密钥只写不回显） ----------

// 迁移 180 未应用时 PostgreSQL 报 42P01（表不存在）。骨架期的价值就是「坑位可见」，
// 因此这里降级为静态元数据 + schemaReady:false，而不是让管理页整页 500 看不到任何支付方式。
function isSchemaMissing(error) {
  return Boolean(error) && (error.code === '42P01' || error.code === '3F000');
}

async function listProviders() {
  let rows = [];
  let schemaReady = true;
  try {
    rows = (await getPool().query('SELECT provider, display_name, priority, enabled, adapter_status, credential_hint, last_test_at, last_test_result, updated_at FROM payment_providers ORDER BY priority, provider')).rows;
  } catch (error) {
    if (!isSchemaMissing(error)) throw error;
    schemaReady = false;
  }
  const byProvider = new Map(rows.map(row => [row.provider, row]));
  const providers = PROVIDERS.map(meta => {
    const row = byProvider.get(meta.provider) || {};
    const registered = Boolean(ADAPTERS[meta.provider]);
    const configured = Boolean(row.credential_hint);
    const status = !registered ? 'NOT_IMPLEMENTED' : !configured ? 'NOT_CONFIGURED' : row.enabled ? 'READY' : 'DISABLED';
    return {
      provider: meta.provider, displayName: meta.displayName, priority: meta.priority,
      enabled: registered && configured && Boolean(row.enabled), adapterStatus: status, configured,
      credentialHint: row.credential_hint || null, lastTestAt: row.last_test_at || null,
      lastTestResult: row.last_test_result || null, required: meta.required, optional: meta.optional || [], docs: meta.docs,
    };
  });
  return { providers, schemaReady };
}

async function listPublicMethods() {
  const { providers, schemaReady } = await listProviders();
  return {
    schemaReady,
    methods: providers
      .filter(p => p.adapterStatus === 'READY' && p.enabled)
      .map(p => ({ provider: p.provider, displayName: p.displayName, priority: p.priority })),
  };
}

const GATEWAY_FORWARDED = new Set(['apple_pay', 'google_pay', 'sepa']);
async function resolveEffectiveConfig(provider, config, db = getPool()) {
  const copy = { ...(config || {}) };
  if (!GATEWAY_FORWARDED.has(provider) || copy.secretKey || copy.gatewaySecretKey) return copy;
  try {
    const stripeRow = (await db.query("SELECT config FROM payment_providers WHERE provider='stripe'")).rows[0];
    if (stripeRow?.config) copy.gatewayConfig = stripeRow.config;
  } catch (_) {}
  return copy;
}

function validateConfig(meta, config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) fail('配置格式无效');
  const clean = {};
  for (const [key, value] of Object.entries(config)) {
    if (typeof value === 'string') clean[key] = value.trim().slice(0, 4000);
    else if (typeof value === 'boolean' || typeof value === 'number') clean[key] = value;
    else fail(`配置项 ${key} 类型无效`);
  }
  const missing = meta.required.filter(key => !clean[key]);
  if (missing.length) fail('缺少必填配置项：' + missing.join(', '));
  return clean;
}

async function saveProvider(provider, input) {
  const meta = PROVIDERS.find(item => item.provider === provider);
  if (!meta) fail('支付方式不存在', 404);
  const config = validateConfig(meta, input.config || {});
  const enabled = Boolean(input.enabled);
  if (enabled && !ADAPTERS[provider]) fail('该支付方式的适配器尚未接入，不能启用（避免误以为已支持线上支付）', 409);
  const secrets = Object.keys(config).filter(key => SECRET_KEYS.has(key) && typeof config[key] === 'string' && config[key]);
  const hint = secrets.length
    ? `已配置凭据（末 4 位 ····${String(config[secrets[0]]).slice(-4)}）`
    : (meta.required.length && meta.required.every(k => config[k])
      ? `已配置（末 4 位 ····${String(config[meta.required[meta.required.length - 1]]).slice(-4)}）`
      : null);
  const status = ADAPTERS[provider] ? (enabled ? 'READY' : (hint ? 'DISABLED' : 'NOT_CONFIGURED')) : 'NOT_IMPLEMENTED';
  await getPool().query(
    `INSERT INTO payment_providers(provider, display_name, priority, enabled, adapter_status, config, credential_hint, updated_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,now())
     ON CONFLICT (provider) DO UPDATE SET display_name=$2, priority=$3, enabled=$4, adapter_status=$5, config=$6, credential_hint=$7, updated_at=now()`,
    [provider, meta.displayName, meta.priority, enabled, status, JSON.stringify(config), hint],
  ).catch(error => {
    if (isSchemaMissing(error)) fail('支付配置表尚未创建（迁移 180 未应用），暂时无法保存配置', 503);
    throw error;
  });
  return { ok: true, adapterStatus: status };
}

async function testProvider(provider) {
  const meta = PROVIDERS.find(item => item.provider === provider);
  if (!meta) fail('支付方式不存在', 404);
  if (!ADAPTERS[provider]) return { ok: false, status: 'NOT_IMPLEMENTED', reason: `${meta.displayName} 适配器尚未接入，无法测试；请先实现适配器后再配置凭据` };
  const row = (await getPool().query('SELECT config, enabled FROM payment_providers WHERE provider=$1', [provider])).rows[0];
  const rawConfig = row?.config || {};
  const missing = meta.required.filter(key => !rawConfig[key]);
  if (missing.length) return { ok: false, status: 'NOT_CONFIGURED', reason: '缺少必填配置项：' + missing.join(', ') };
  const config = await resolveEffectiveConfig(provider, rawConfig);
  // 适配器接入后：这里调用 adapter.verifyConfig(config) 做只读连通性测试
  let result;
  try {
    result = typeof ADAPTERS[provider].verifyConfig === 'function'
      ? await ADAPTERS[provider].verifyConfig(config)
      : { ok: false, reason: '适配器未提供连通性测试方法' };
  } catch (error) { result = { ok: false, reason: error?.message || String(error) }; }
  await getPool().query('UPDATE payment_providers SET last_test_at=now(), last_test_result=$2 WHERE provider=$1', [provider, JSON.stringify(result)]);
  return result;
}

// ---------- 统一支付接口 ----------

async function createIntent(provider, input, user) {
  const meta=PROVIDERS.find(item=>item.provider===provider);
  if(!meta)fail('支付方式不存在',404);
  const adapter=ADAPTERS[provider];
  if(!adapter)fail(meta.displayName+' 适配器尚未接入，暂不能发起线上支付',501);
  if(!user||user.role!=='owner')fail('仅订单所属消费者可发起支付',403);
  const orderId=String(input?.orderId||'').toLowerCase();
  if(!isUuidv7(orderId))fail('订单编号无效');
  const c=await getPool().connect();
  try{
    await c.query('BEGIN');
    const order=(await c.query("SELECT o.id,o.status,o.currency FROM storefront_orders o JOIN app_users u ON u.entity_uuid=o.owner_user_uuid WHERE o.id=$1 AND u.id=$2 AND u.role='owner' AND u.enabled FOR UPDATE OF o",[orderId,user.id])).rows[0];
    if(!order)fail('订单不存在',404);
    if(!['allocated','partially_paid'].includes(order.status))fail('订单未完成报价确认与库存预占，或已付清',409);
    const quote=(await c.query("SELECT q.id,q.total_minor FROM storefront_order_quotes q JOIN storefront_order_responses r ON r.quote_id=q.id AND r.decision='accept' WHERE q.order_id=$1 ORDER BY q.revision DESC LIMIT 1",[orderId])).rows[0];
    if(!quote)fail('订单尚无已接受报价',409);
    await assertReserved(c,orderId);
    const paid=(await c.query("SELECT COALESCE(sum(p.amount_minor),0)::text AS n FROM storefront_order_payments p WHERE p.order_id=$1 AND NOT EXISTS(SELECT 1 FROM storefront_payment_reversals z WHERE z.payment_id=p.id)",[orderId])).rows[0].n;
    const amountMinor=paymentAmount(quote.total_minor,paid,input?.amountMinor,input?.currency,order.currency),currency=order.currency;
    const providerRow=(await c.query('SELECT enabled,config FROM payment_providers WHERE provider=$1',[provider])).rows[0];
    if(!providerRow?.enabled)fail(meta.displayName+' 尚未启用',409);
    const pending=(await c.query("SELECT id,provider,provider_intent_id,amount_minor,currency,status,metadata FROM payment_intents WHERE order_id=$1 AND (status IN ('created','pending') OR (status='succeeded' AND NOT EXISTS(SELECT 1 FROM storefront_order_payments p WHERE p.id=payment_intents.id))) ORDER BY created_at DESC LIMIT 1",[orderId])).rows[0];
    if(pending){
      if(pending.status==='succeeded'||pending.provider!==provider||Number(pending.amount_minor)!==amountMinor||pending.currency!==currency)fail('该订单已有待处理支付，请勿重复付款',409);
      // 重放恢复：首次响应可能已丢失，只回 intentId 客户无法继续付款。
      // approveUrl 已落 metadata 直接回；clientSecret 不落库，向服务商取回（Stripe/Klarna），
      // 取回失败回 503 让客户重试，绝不回一个付不了款的死重放。
      const approveUrl=pending.metadata?.approveUrl||null;
      let clientSecret=approveUrl;
      if(!clientSecret&&typeof adapter.retrieveIntent==='function'){
        const cfg=await resolveEffectiveConfig(provider,providerRow.config,c);
        let recovered;try{recovered=await adapter.retrieveIntent({providerIntentId:pending.provider_intent_id,config:cfg})}catch(_){fail('支付恢复失败，请稍后重试',503)}
        clientSecret=recovered?.clientSecret||null;
      }
      if(!clientSecret&&!approveUrl)fail('支付恢复失败，请稍后重试',503);
      await c.query('COMMIT');
      return {intentId:pending.id,providerIntentId:pending.provider_intent_id,status:pending.status,clientSecret,approveUrl,replayed:true};
    }
    let idempotencyKey=[orderId,quote.id,provider,amountMinor,currency].join(':');
    const existing=(await c.query(`SELECT id,status FROM payment_intents
      WHERE order_id=$1 AND provider=$2 AND amount_minor=$3 AND currency=$4 AND metadata->>'quoteId'=$5
      ORDER BY created_at DESC,id DESC LIMIT 1`,[orderId,provider,amountMinor,currency,quote.id])).rows[0];
    if(existing){
      // 终态失败/取消后允许同报价同金额重新发起：换 attempt 键，避免被旧记录永久 409 堵死；
      // 非终态仍 409 防重复扣款（pending 查询通常已先拦截，这里兜底）。
      if(['failed','cancelled','canceled'].includes(existing.status))idempotencyKey+=':retry:'+existing.id;
      else fail('该报价已有支付记录，请先核对支付状态',409);
    }
    const effectiveConfig=await resolveEffectiveConfig(provider,providerRow.config,c);
    const result=await adapter.createIntent({orderId,amountMinor,currency,metadata:{quoteId:quote.id},config:effectiveConfig,idempotencyKey});
    if(typeof result?.providerIntentId!=='string'||!result.providerIntentId||result.providerIntentId.length>300)fail('服务商未返回有效支付意图',502);
    const intentMeta={quoteId:quote.id,...(result.approveUrl?{approveUrl:result.approveUrl}:{})};
    const created=(await c.query("INSERT INTO payment_intents(order_id,provider,provider_intent_id,amount_minor,currency,status,idempotency_key,metadata) VALUES($1,$2,$3,$4,$5,'pending',$6,$7) RETURNING id",[orderId,provider,result.providerIntentId,amountMinor,currency,idempotencyKey,JSON.stringify(intentMeta)])).rows[0];
    await c.query('COMMIT');
    return {intentId:created.id,providerIntentId:result.providerIntentId,status:'pending',clientSecret:result.clientSecret||null,approveUrl:result.approveUrl||null,replayed:false};
  }catch(error){await c.query('ROLLBACK').catch(()=>{});throw error}finally{c.release()}
}

// 回调：幂等落库 → 调用适配器验签与解析 → 只有确认成功才推进支付意图与订单
async function handleWebhook(provider,payload,headers,rawBody){
  const meta=PROVIDERS.find(item=>item.provider===provider),adapter=ADAPTERS[provider];
  if(!meta)fail('支付方式不存在',404);
  if(!adapter)fail('支付适配器尚未接入',501);
  const rawConfig=(await getPool().query('SELECT config FROM payment_providers WHERE provider=$1',[provider])).rows[0]?.config||{};
  const config=await resolveEffectiveConfig(provider,rawConfig);
  let parsed;try{parsed=await adapter.confirmWebhook({payload,rawBody,headers,config})}catch(_){fail('回调验签失败',400)}
  if(typeof parsed?.eventId!=='string'||!parsed.eventId||parsed.eventId.length>300)fail('回调缺少有效事件 ID');
  const c=await getPool().connect();
  let intent,event,replayed=false;
  try{
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[provider+':'+parsed.eventId]);
    const prior=(await c.query('SELECT id,status,intent_id FROM payment_webhook_events WHERE provider=$1 AND event_id=$2 FOR UPDATE',[provider,parsed.eventId])).rows[0];
    replayed=!!prior;
    if(prior&&['processed','ignored'].includes(prior.status)){await c.query('COMMIT');return {ok:true,replayed:true,eventStatus:prior.status}}
    if(prior?.status==='failed')fail('该回调已被拒绝，需人工核对',409);
    intent=parsed.providerIntentId?(await c.query('SELECT id,order_id,amount_minor,currency,status,confirmed_at FROM payment_intents WHERE provider=$1 AND provider_intent_id=$2 FOR UPDATE',[provider,parsed.providerIntentId])).rows[0]:null;
    if(parsed.status==='succeeded'&&!intent)fail('未找到支付意图，请稍后重试',503);
    if(prior&&prior.intent_id!==(intent?.id||null))fail('回调关联的支付意图不一致',409);
    event=prior||(await c.query("INSERT INTO payment_webhook_events(provider,event_id,event_type,intent_id,payload,status) VALUES($1,$2,$3,$4,$5,'received') RETURNING id",[provider,parsed.eventId,parsed.eventType||'unknown',intent?.id||null,JSON.stringify(payload||{})])).rows[0];
    // Only a verified terminal cancellation closes the existing Stripe intent.
    // A failed card attempt can still be retried on that same intent.
    if(provider==='stripe' && parsed.eventType==='payment_intent.canceled' && parsed.status==='failed'){
      if(!intent)fail('未找到支付意图，请稍后重试',503);
      if(['created','pending'].includes(intent.status)){
        await c.query("UPDATE payment_intents SET status='cancelled',updated_at=now() WHERE id=$1",[intent.id]);
      }
      await c.query("UPDATE payment_webhook_events SET status='processed',processed_at=now() WHERE id=$1",[event.id]);
      await c.query('COMMIT');
      return {ok:true,replayed,eventStatus:'processed'};
    }
    if(parsed.status!=='succeeded'){
      await c.query("UPDATE payment_webhook_events SET status='ignored',processed_at=now() WHERE id=$1",[event.id]);await c.query('COMMIT');return {ok:true,replayed,eventStatus:'ignored'};
    }
    if(!Number.isSafeInteger(Number(parsed.amountMinor))||Number(parsed.amountMinor)!==Number(intent.amount_minor)||String(parsed.currency||'').toUpperCase()!==intent.currency||!['created','pending','succeeded'].includes(intent.status)){
      await c.query("UPDATE payment_webhook_events SET status='failed',error='金额、币种或支付状态不匹配',processed_at=now() WHERE id=$1",[event.id]);await c.query('COMMIT');fail('金额、币种或支付状态不匹配',400);
    }
    const extraMeta=parsed.captureId?JSON.stringify({captureId:parsed.captureId}):'{}';
    intent=(await c.query("UPDATE payment_intents SET status='succeeded',confirmed_at=COALESCE(confirmed_at,now()),metadata=COALESCE(metadata,'{}'::jsonb)||$2::jsonb,updated_at=now() WHERE id=$1 RETURNING id,order_id,amount_minor,currency,confirmed_at",[intent.id,extraMeta])).rows[0];
    await c.query('COMMIT');
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
  // Intents and events are durable before settlement. Repeated events use the same receipt ID,
  // date and reference even if the provider sends multiple event IDs or the process restarts.
  try{
    if(!orderStore||typeof orderStore.recordPayment!=='function')fail('订单服务未就绪',503);
    await orderStore.recordPayment(intent.order_id,settlementInput(provider,intent));
    await getPool().query("UPDATE payment_webhook_events SET status='processed',error=NULL,processed_at=now() WHERE id=$1",[event.id]);
  }catch(_){
    await getPool().query("UPDATE payment_webhook_events SET error='收款入账待重试' WHERE id=$1 AND status='received'",[event.id]);
    fail('支付已确认但订单入账尚未完成，请重试回调',503);
  }
  return {ok:true,replayed,eventStatus:'processed',intentStatus:'succeeded'};
}

// Only this worker can pass a fourth argument. Never accept a provider ID from a public request.
async function reconcileRefunds(onError = () => {}) {
  const { rows } = await getPool().query(`SELECT id,provider,metadata->'refundInFlight' AS request
    FROM payment_intents WHERE status='succeeded'
      AND metadata->'refundInFlight'->>'providerRefundId' IS NOT NULL
      AND updated_at < now() - interval '30 seconds'
    ORDER BY updated_at,id LIMIT 20`);
  const stats={checked:rows.length,settled:0,pending:0,errors:0};
  for(const {id,provider,request} of rows){
    if(!request?.providerRefundId||!ADAPTERS[provider]?.retrieveRefund)continue;
    try{
      await refund(provider,id,{...request,verified:true,cancelRefund:request.returnId===null},request.providerRefundId);
      stats.settled++;
    }catch(error){
      if(error.code==='REFUND_PENDING')stats.pending++;
      else {stats.errors++;onError({intentId:id,status:error.statusCode||500});}
    }
  }
  return stats;
}

async function refund(provider,intentId,input,lookupOnly){
  const meta=PROVIDERS.find(item=>item.provider===provider),adapter=ADAPTERS[provider];
  if(!meta)fail('支付方式不存在',404);
  if(!adapter||typeof adapter.refund!=='function')fail(meta.displayName+' 退款适配器未接入',501);
  if(!isUuidv7(intentId)||!isUuidv7(input?.refundId)||input?.verified!==true)fail('线上退款请求资料无效');
  const amountMinor=Number(input?.amountMinor);
  const reason=typeof input?.reason==='string'?input.reason.trim():'';
  const isCancel=input?.cancelRefund===true;
  if(!Number.isSafeInteger(amountMinor)||amountMinor<=0||!reason||reason.length>2000||(!isCancel&&!isUuidv7(input?.returnId)))fail('线上退款金额、原因或关联单据无效');
  if(!orderStore||(isCancel?typeof orderStore.recordCancelRefund!=='function':typeof orderStore.recordRefund!=='function'))fail('订单服务未就绪',503);

  const pool=getPool();
  const lookup='SELECT id,order_id,provider,provider_intent_id,amount_minor,currency,status,metadata FROM payment_intents WHERE id=$1';
  const initial=(await pool.query(lookup,[intentId])).rows[0];
  if(!initial||initial.provider!==provider)fail('支付意图不存在',404);
  const key='online-refund:'+initial.order_id;
  const lockClient=typeof pool.connect==='function'?await pool.connect():null;
  const db=lockClient||pool;
  let inTransaction=false,discard=false;
  let intent,refundId,finish,effectiveConfig,request;
  try{
  if(lockClient){
    await db.query('BEGIN');
    inTransaction=true;
    // Transaction locks work through transaction-pooling proxies. Serialize both order and request ID.
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[key]);
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['refund-id:'+input.refundId.toLowerCase()]);
  }
  // Waiting on the order lock may have changed both settlement and intent status.
  intent=(await db.query(lookup,[intentId])).rows[0];
  if(!intent||intent.provider!==provider||intent.order_id!==initial.order_id)fail('支付意图已变更',409);
  const order=(await db.query('SELECT id,status FROM storefront_orders WHERE id=$1',[intent.order_id])).rows[0];
  if(!order)fail('关联订单不存在',404);
  const ledger=(await db.query('SELECT COALESCE((SELECT sum(p.amount_minor) FROM storefront_order_payments p WHERE p.order_id=$1 AND NOT EXISTS(SELECT 1 FROM storefront_payment_reversals z WHERE z.payment_id=p.id)),0)::bigint AS paid,COALESCE((SELECT sum(f.amount_minor) FROM storefront_return_refunds f WHERE f.order_id=$1 AND NOT EXISTS(SELECT 1 FROM storefront_refund_reversals z WHERE z.refund_id=f.id)),0)::bigint AS refunded',[intent.order_id])).rows[0];
  // 重放同一退款 ID 直接返回原结果，不因累计校验误报 409 诱导换 ID 重复出款
  const priorRefund=(await db.query(`SELECT f.order_id,f.return_id,f.amount_minor,f.method,f.reference,f.note,
    EXISTS(SELECT 1 FROM storefront_refund_reversals z WHERE z.refund_id=f.id) AS reversed
    FROM storefront_return_refunds f WHERE f.id=$1`,[input.refundId])).rows[0];
  const prefix='online-refund:'+provider+':';
  const returnId=isCancel?null:input.returnId.toLowerCase();
  refundId=input.refundId.toLowerCase();
  const active=(await db.query(`SELECT id,metadata->'refundInFlight' AS request FROM payment_intents
    WHERE metadata ? 'refundInFlight' AND (order_id=$1 OR metadata->'refundInFlight'->>'refundId'=$2)`,[intent.order_id,refundId])).rows[0];
  const pending=active?.request;
  const matches=active?.id===intent.id && pending?.refundId===refundId &&
    pending.amountMinor===amountMinor && pending.returnId===returnId && pending.reason===reason;
  if(lookupOnly && (!matches || pending.providerRefundId!==lookupOnly))fail('待核对退款已变更',409);
  // Legacy references contain provider but no intent ID. Attribute them only when unambiguous.
  let ids=intent.metadata?.onlineRefundIds;
  if(!ids){
    const legacy=await db.query(`SELECT f.id FROM storefront_return_refunds f
      WHERE f.order_id=$1 AND f.method='other' AND starts_with(f.reference,$2)
      AND NOT EXISTS(SELECT 1 FROM payment_intents p WHERE p.order_id=$1 AND p.provider=$3
        AND p.id<>$4 AND p.status IN ('succeeded','refunded'))`,[intent.order_id,prefix,provider,intent.id]);
    ids=legacy.rows.map(row=>row.id).filter(id=>!matches||id!==refundId);
  }
  finish=async(client)=>client.query(`UPDATE payment_intents SET
    metadata=(COALESCE(metadata,'{}'::jsonb)-'refundInFlight') || jsonb_build_object('onlineRefundIds',$2::jsonb),
    status=CASE WHEN amount_minor=(SELECT sum(f.amount_minor) FROM storefront_return_refunds f
      WHERE f.order_id=$3 AND f.id=ANY($4::uuid[]) AND NOT EXISTS(SELECT 1 FROM storefront_refund_reversals z WHERE z.refund_id=f.id))
      THEN 'refunded' ELSE status END,updated_at=now() WHERE id=$1 AND metadata->'refundInFlight'->>'refundId'=$5`,
    [intent.id,JSON.stringify([...ids,refundId]),intent.order_id,[...ids,refundId],refundId]);
  if(priorRefund){
    if(priorRefund.reversed||priorRefund.order_id!==intent.order_id||priorRefund.return_id!==returnId||
      Number(priorRefund.amount_minor)!==amountMinor||priorRefund.method!=='other'||priorRefund.note!==reason||
      !priorRefund.reference?.startsWith(prefix)||(!matches&&!ids.includes(refundId)))fail('退款编号不匹配或已冲销，请核对原退款记录',409);
    if(matches)await finish(db);
    if(inTransaction){await db.query('COMMIT');inTransaction=false;}
    return {ok:true,refundId,providerRefundId:priorRefund.reference.slice(prefix.length),status:'succeeded',replayed:true};
  }
  if(intent.status!=='succeeded')fail('只有已确认收款的支付记录可以发起线上退款',409);
  if(active&&!matches)fail('订单存在未确认退款，请先核对原退款编号，勿重复出款',409);
  const total=(await db.query(`SELECT COALESCE(sum(f.amount_minor),0) AS refunded FROM storefront_return_refunds f
    WHERE f.order_id=$1 AND f.id=ANY($2::uuid[]) AND NOT EXISTS(SELECT 1 FROM storefront_refund_reversals z WHERE z.refund_id=f.id)`,
    [intent.order_id,ids])).rows[0];
  if(ids.includes(refundId))fail('退款记录缺失，请核对原退款编号',409);
  if(BigInt(total.refunded)+BigInt(amountMinor)>BigInt(intent.amount_minor))fail('线上退款金额不能超过该笔支付总额',409);
  if(BigInt(ledger.refunded)+BigInt(amountMinor)>BigInt(ledger.paid))fail('累计退款将超过订单实收金额，已阻止退款',409);
  if(isCancel&&order.status!=='cancelled')fail('只有已取消订单可发起线上取消退款',409);
  if(!isCancel){
    const ret=(await db.query('SELECT id,order_id,status FROM storefront_return_requests WHERE id=$1',[input.returnId])).rows[0];
    if(!ret||ret.order_id!==intent.order_id||ret.status!=='approved')fail('仅已批准的退货申请可发起线上退款',409);
    if(!(await db.query('SELECT 1 FROM storefront_return_receipts WHERE request_id=$1 LIMIT 1',[input.returnId])).rowCount)fail('请先登记实际退货收货再退款',409);
    // 出款前预检台账的退货货值上限：否则服务商已出款、台账拒绝、无记录可对账，换 ID 重试会重复退款
    const orderItems=(await db.query('SELECT items FROM storefront_orders WHERE id=$1',[intent.order_id])).rows[0]?.items||[];
    const received=(await db.query('SELECT oi.sku_uuid AS "skuUuid",sum(x.quantity)::int AS quantity FROM storefront_return_receipt_items x JOIN storefront_return_items ri ON ri.id=x.return_item_id JOIN storefront_return_requests rr ON rr.id=ri.request_id JOIN storefront_order_items oi ON oi.id=ri.order_item_id WHERE rr.order_id=$1 GROUP BY oi.sku_uuid',[intent.order_id])).rows;
    let eligible=0n;
    for(const line of received){
      const snap=orderItems.find(x=>x.skuUuid===line.skuUuid);
      const unit=snap?Math.round(Number(snap.unitPrice)*100):NaN;
      if(!Number.isSafeInteger(unit)||unit<0)fail('退款货值核对失败，请核对订单价格快照',409);
      eligible+=BigInt(unit)*BigInt(line.quantity);
    }
    if(BigInt(ledger.refunded)+BigInt(amountMinor)>eligible)fail('退款金额超过实际退货商品货值，已在出款前阻止',409);
  }

  const rawConfig=(await db.query('SELECT config FROM payment_providers WHERE provider=$1',[provider])).rows[0]?.config||{};
  effectiveConfig=await resolveEffectiveConfig(provider,rawConfig,db);
  // Persist the request before dispatch so a timeout cannot invite a second payout with a fresh key.
  const now=Date.now();
  if(active && now-pending.lastAttempt<30_000)fail('退款结果待核对，请间隔三十秒再查询',409);
  if(active && !pending.providerRefundId && (!Number.isFinite(pending.startedAt)||now-pending.startedAt>=15*60_000)){
    fail('退款结果待核对，短时间内请勿重复提交，超过十五分钟请人工对账',409);
  }
  request={...pending,refundId,returnId,amountMinor,reason,startedAt:pending?.startedAt??now,lastAttempt:now};
  await db.query(`UPDATE payment_intents SET metadata=COALESCE(metadata,'{}'::jsonb) ||
    jsonb_build_object('refundInFlight',$2::jsonb),updated_at=now() WHERE id=$1`,
    [intent.id,JSON.stringify(request)]);
  if(inTransaction){await db.query('COMMIT');inTransaction=false;}
  }finally{
    if(inTransaction)await db.query('ROLLBACK').catch(()=>{discard=true;});
    lockClient?.release(discard);
  }
  const params={
    providerIntentId:intent.provider_intent_id,
    captureId:request.captureId||intent.metadata?.captureId||null,
    amountMinor,
    currency:intent.currency,
    reason,
    config:effectiveConfig,
    idempotencyKey:refundId,
  };
  let providerRes;
  if(request.providerRefundId){
    if(!adapter.retrieveRefund)fail('该渠道需人工核对原退款单，请勿重复发起',409);
    providerRes=await adapter.retrieveRefund({...params,providerRefundId:request.providerRefundId});
    if(providerRes?.refundId!==request.providerRefundId)fail('渠道退款单号不匹配',409);
  }else{
    if(lookupOnly)fail('自动核对禁止发起退款',409);
    providerRes=await adapter.refund(params);
    // Save the provider reference before ledger writes, including when settlement fails locally.
    if(providerRes?.refundId && adapter.retrieveRefund){
      const original=JSON.stringify(request);
      request={...request,providerRefundId:providerRes.refundId,captureId:providerRes.captureId||params.captureId};
      const saved=await pool.query(`UPDATE payment_intents SET metadata=jsonb_set(metadata,'{refundInFlight}',$2::jsonb),
        updated_at=now() WHERE id=$1 AND metadata->'refundInFlight'=$3::jsonb`,
        [intent.id,JSON.stringify(request),original]);
      if(saved.rowCount!==1)fail('退款请求已变更，请重新核对原单',409);
    }
  }
  const status=String(providerRes?.status||'').toLowerCase();
  if(['failed','canceled','cancelled'].includes(status)){
    await pool.query("UPDATE payment_intents SET metadata=metadata-'refundInFlight',updated_at=now() WHERE id=$1 AND metadata->'refundInFlight'=$2::jsonb",[intent.id,JSON.stringify(request)]);
    fail('支付服务商退款失败或已取消，未入账',409);
  }
  if(!providerRes?.refundId||status!==(provider==='paypal'?'completed':'succeeded')){
    throw Object.assign(Error('支付服务商尚未确认退款，未入账，请核对原退款编号，勿换号重试'),{statusCode:409,code:'REFUND_PENDING'});
  }

  const settlement={
    id:refundId,
    amount:(amountMinor/100).toFixed(2),
    method:'other',
    reference:`online-refund:${provider}:${providerRes.refundId}`,
    refundedOn:new Date().toISOString().slice(0,10),
    note:reason,
    verified:true,
  };
  if(isCancel)await orderStore.recordCancelRefund(intent.order_id,settlement);
  else await orderStore.recordRefund(input.returnId,settlement);

  await finish(pool);
  return {ok:true,refundId,providerRefundId:providerRes.refundId,status:providerRes.status};

}

async function status(intentId) {
  const row = (await getPool().query('SELECT id, order_id, provider, amount_minor, currency, status, provider_intent_id, created_at, confirmed_at FROM payment_intents WHERE id=$1', [intentId])).rows[0];
  if (!row) fail('支付意图不存在', 404);
  return row;
}

registerPaymentAdapters(registerAdapter);

module.exports = { PROVIDERS, ADAPTERS, registerAdapter, adapterStatus, setOrderStore, setPool, listProviders, listPublicMethods, saveProvider, testProvider, createIntent, handleWebhook, refund, reconcileRefunds, status };
