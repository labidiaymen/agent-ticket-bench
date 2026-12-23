import { domainEvent } from '../events/event-bus.js';

/** Units of one SKU held in one warehouse for one order. */
export function reservation(orderId, sku, warehouseId, quantity) {
  return Object.freeze({ orderId, sku, warehouseId, quantity });
}

export function stockReserved(orderId, sku, warehouseId, quantity) {
  return domainEvent('StockReserved', { orderId, sku, warehouseId, quantity });
}

export function stockReleased(orderId, sku, warehouseId, quantity) {
  return domainEvent('StockReleased', { orderId, sku, warehouseId, quantity });
}

export function stockShipped(orderId, sku, warehouseId, quantity) {
  return domainEvent('StockShipped', { orderId, sku, warehouseId, quantity });
}
