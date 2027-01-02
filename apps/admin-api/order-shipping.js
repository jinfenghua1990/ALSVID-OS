'use strict';

const { isDeepStrictEqual } = require('node:util');
const { isUuidv7 } = require('./uuidv7');
const { calculateShipping, normalizeTemplate } = require('./shipping-rate-engine');

function fail(message, statusCode = 409) {
  throw Object.assign(new Error(message), { statusCode });
}

function routesOf(items) {
  if (!Array.isArray(items) || !items.length || items.length > 50) fail('请选择每行商品的仓库和配送方式', 400);
  const routes = items.map(item => {
    if (!isUuidv7(item?.itemId) || typeof item.warehouseId !== 'string' || !item.warehouseId.trim()
      || item.warehouseId.length > 128 || typeof item.method !== 'string' || !item.method.trim()
      || item.method.length > 60) fail('发货行、仓库或配送方式无效', 400);
    return { itemId: item.itemId.toLowerCase(), warehouseId: item.warehouseId.trim(), method: item.method.trim() };
  });
  if (new Set(routes.map(x => x.itemId)).size !== routes.length) fail('发货行重复', 400);
  return routes.sort((a,b) => a.itemId.localeCompare(b.itemId));
}

function destinationOf(delivery) {
  const raw = String(delivery?.country || '').trim().toUpperCase();
  const country = /^(GERMANY|DEUTSCHLAND|德国)$/.test(raw) ? 'DE' : /^(CHINA|中国)$/.test(raw) ? 'CN' : raw;
  const postalCode = String(delivery?.postalCode || '').trim().toUpperCase().replace(/\s+/g,'');
  if (!/^[A-Z]{2}$/.test(country) || !postalCode || country === 'DE' && !/^\d{5}$/.test(postalCode)) {
    fail('订单国家或邮编无法识别，请核对原始收货地址');
  }
  return { country, postalCode, region: String(delivery.region || '').trim().toUpperCase() };
}

// Trusted inputs are the immutable request and the current inventory views.
// Admin selects a route, never a SKU price, quantity, free flag or destination.
async function loadLines(c, order, routes, cents) {
  const {rows} = await c.query(`
    SELECT i.id,i.quantity,i.sku_uuid AS "skuUuid",s.code AS sku,p.kind,
      w.id AS "warehouseId",w.entity_uuid AS "warehouseUuid",
      b.available_quantity AS available,b.on_hand_quantity AS ledger,ws.quantity AS balance
    FROM storefront_order_items i
    JOIN skus s ON s.entity_uuid=i.sku_uuid AND NOT s.disabled
    JOIN products p ON p.entity_uuid=s.product_uuid AND p.status='启用'
    JOIN jsonb_to_recordset($2::jsonb) AS route("itemId" uuid,"warehouseId" text) ON route."itemId"=i.id
    JOIN warehouses w ON w.id=route."warehouseId" AND w.status='启用'
      AND w.kind IN ('国内仓','海外仓') AND w.business_types ? 'B2C'
    JOIN warehouse_stock ws ON ws.sku_uuid=i.sku_uuid AND ws.warehouse_uuid=w.entity_uuid
    JOIN inventory_available_balances b ON b.sku_uuid=i.sku_uuid AND b.warehouse_uuid=w.entity_uuid
    WHERE i.order_id=$1 ORDER BY i.id FOR SHARE OF w,s,p`, [order.id, JSON.stringify(routes)]);
  if (!Array.isArray(order.items) || rows.length !== routes.length || rows.length !== order.items.length) {
    fail('请为每行商品选择已启用、有库存记录且支持 B2C 的发货仓');
  }
  let subtotal = 0;
  const lines = rows.map(row => {
    const route = routes.find(r => r.itemId === row.id);
    const item = order.items.find(x => x.skuUuid === row.skuUuid);
    const price = cents(item?.unitPrice);
    if (!route || !item || item.sku !== row.sku || item.quantity !== row.quantity
        || item.currency !== order.currency || !(price > 0)) fail('订单商品快照不一致，请核对');
    if (!['vehicle','part'].includes(row.kind)) fail('当前商品履约类型不支持实体运费');
    if (row.ledger == null || row.balance == null || Number(row.ledger) !== Number(row.balance)
        || !Number.isSafeInteger(Number(row.available)) || Number(row.available) < row.quantity) {
      fail('所选仓库的库存不足或账实不符，请重新选仓');
    }
    subtotal += price * row.quantity;
    return { ...route, warehouseUuid: row.warehouseUuid, sku: row.sku, quantity: row.quantity,
      fulfillment: 'physical', currency: order.currency, unitPriceMinor: price };
  });
  if (!Number.isSafeInteger(subtotal) || subtotal !== Number(order.subtotal_minor)) fail('订单小计与商品快照不一致');
  return lines;
}

async function rateOrder(c, order, input, cents) {
  const routes = routesOf(input);
  const destination = destinationOf(order.delivery);
  const lines = await loadLines(c, order, routes, cents);
  // Select the latest revision BEFORE filtering: disabling or moving a template
  // must never resurrect an earlier active revision.
  const {rows} = await c.query(`
    SELECT * FROM (SELECT DISTINCT ON(id) id,revision,warehouse_id,config
      FROM shipping_rate_template_versions ORDER BY id,revision DESC) latest
    WHERE warehouse_id=ANY($1::text[])`, [[...new Set(routes.map(x => x.warehouseId))]]);
  const templates = rows.filter(t => t.config.enabled).map(t => {
    const config = normalizeTemplate(t.config);
    if (config.warehouseId !== t.warehouse_id) fail('模板与仓库不一致');
    return { ...config, id: t.id, revision: t.revision };
  });
  const {groups, totals} = calculateShipping({ templates, destination, lines });
  const amountMinor = totals[order.currency];
  if (!groups.length || !Number.isSafeInteger(amountMinor)) fail('订单运费无有效结果');
  return { version: 1, currency: order.currency, destination, items: routes, groups, amountMinor,
    warehouses: lines.map(({itemId,warehouseUuid}) => ({itemId,warehouseUuid})) };
}

function checkEstimate(actual, expected, shipping) {
  if (!actual || actual.amountMinor !== shipping || !isDeepStrictEqual(actual, expected)) {
    fail('运费、库存或模板已变化，请重新测算后报价');
  }
}

function checkAllocation(snapshot, requested, warehouses) {
  if (!snapshot) return; // Historical and explicitly manual quotes.
  if (snapshot.version !== 1 || snapshot.items.length !== requested.length ||
      snapshot.items.some(route => !requested.some(x => x.itemId === route.itemId && x.warehouseId === route.warehouseId)
        || !snapshot.warehouses.some(w => w.itemId === route.itemId && w.warehouseUuid === warehouses.get(route.warehouseId)?.warehouseUuid))) {
    fail('预占仓库必须与客户已接受的运费报价一致');
  }
}

module.exports = { rateOrder, checkEstimate, checkAllocation, loadLines, routesOf };
