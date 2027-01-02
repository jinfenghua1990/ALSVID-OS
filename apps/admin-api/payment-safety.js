'use strict';
const {isUuidv7}=require('./uuidv7');
function fail(message,statusCode=409){throw Object.assign(new Error(message),{statusCode})}
function paymentAmount(total,paid,expected,currency,actualCurrency){
 const amount=Number(total)-Number(paid);
 if(!Number.isSafeInteger(Number(total))||!Number.isSafeInteger(Number(paid))||Number(paid)<0||!Number.isSafeInteger(amount)||amount<=0||amount>10000000000)fail('订单应收余额无效');
 if(!['EUR','CNY'].includes(actualCurrency)||expected!=null&&(!Number.isSafeInteger(expected)||expected!==amount)||currency!=null&&currency!==actualCurrency)fail('应收金额或币种已变化，请重新核对');
 return amount;
}
function settlementInput(provider,intent){
 if(!isUuidv7(intent.id)||!Number.isSafeInteger(Number(intent.amount_minor))||Number(intent.amount_minor)<=0||!intent.confirmed_at||!Number.isFinite(Date.parse(intent.confirmed_at)))fail('支付确认资料无效');
 return {id:intent.id,amount:(Number(intent.amount_minor)/100).toFixed(2),method:'other',reference:'online:'+provider+':'+intent.id,receivedOn:new Date(intent.confirmed_at).toISOString().slice(0,10),note:'线上支付确认（'+provider+'）',verified:true};
}
// The caller holds the order row lock, also taken by intent creation, cancellation and settlement.
async function assertReserved(c, orderId) {
 const {rows}=await c.query(`
   SELECT i.id,r.id AS reservation
   FROM storefront_order_items i
   LEFT JOIN storefront_order_allocations a ON a.item_id=i.id
   LEFT JOIN inventory_reservations r ON r.id=a.reservation_id AND r.status='reserved'
     AND r.source_type='storefront_order' AND r.storefront_order_item_uuid=i.id
     AND r.quantity=i.quantity AND r.sku_uuid=i.sku_uuid AND r.warehouse_uuid=a.warehouse_uuid
   WHERE i.order_id=$1`,[orderId]);
 if(!rows.length || rows.some(line=>!line.reservation))fail('库存预占不完整，请核对订单后再收款');
}

async function assertNoPendingPayment(c, orderId, settlement) {
 const {rows}=await c.query(`
   SELECT i.id,i.provider,i.status,i.amount_minor,i.confirmed_at
   FROM payment_intents i WHERE i.order_id=$1 AND
     (i.status IN ('created','pending') OR (i.status='succeeded' AND NOT EXISTS
       (SELECT 1 FROM storefront_order_payments p WHERE p.id=i.id AND p.order_id=i.order_id)))
   ORDER BY i.id FOR UPDATE OF i`,[orderId]);
 for(const intent of rows){
   if(settlement && intent.status==='succeeded' && intent.id===settlement.id) {
     const expected=settlementInput(intent.provider,intent);
     if(Object.keys(expected).every(key=>expected[key]===settlement[key]))continue;
   }
   fail('订单有处理中或待入账的线上支付，请先核对支付结果');
 }
}
module.exports={paymentAmount,settlementInput,assertReserved,assertNoPendingPayment};
