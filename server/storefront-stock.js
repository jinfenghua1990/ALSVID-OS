'use strict';

async function hasGermanB2cStock(client, skuUuid, quantity) {
  const result = await client.query(
    'SELECT 1 FROM warehouses warehouse ' +
    'LEFT JOIN LATERAL (SELECT COALESCE(sum(ledger.quantity_delta), 0) AS quantity ' +
    'FROM inventory_condition_ledger ledger ' +
    'JOIN warehouse_locations location ON location.id = ledger.location_uuid ' +
    "WHERE location.warehouse_uuid = warehouse.entity_uuid AND location.status = '启用' " +
    "AND ledger.sku_uuid = $1 AND ledger.condition = 'available') stock ON true " +
    'LEFT JOIN LATERAL (SELECT COALESCE(sum(reservation.quantity), 0) AS quantity ' +
    'FROM inventory_reservations reservation ' +
    "WHERE reservation.warehouse_uuid = warehouse.entity_uuid AND reservation.sku_uuid = $1 AND reservation.status = 'reserved') reserved ON true " +
    "WHERE warehouse.country_code = 'DE' AND warehouse.warehouse_purpose = 'B2C 仓' " +
    "AND warehouse.status = '启用' AND stock.quantity - reserved.quantity >= $2 LIMIT 1",
    [skuUuid, quantity],
  );
  return result.rowCount > 0;
}

module.exports = { hasGermanB2cStock };
