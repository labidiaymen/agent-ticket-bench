import { domainEvent } from '../events/event-bus.js';

export function orderCreated(orderId, customerId, region) {
  return domainEvent('OrderCreated', { orderId, customerId, region });
}

export function orderConfirmed(orderId, total) {
  return domainEvent('OrderConfirmed', { orderId, total });
}

export function orderLineShipped(orderId, sku, quantity) {
  return domainEvent('OrderLineShipped', { orderId, sku, quantity });
}

export function orderShipped(orderId) {
  return domainEvent('OrderShipped', { orderId });
}

export function orderCancelled(orderId, refund) {
  return domainEvent('OrderCancelled', { orderId, refund });
}

export function orderLinesCancelled(orderId, lines, refund, newTotal) {
  const cancelledLines = Object.freeze(lines.map(({ sku, quantity }) => Object.freeze({ sku, quantity })));
  return domainEvent('OrderLinesCancelled', { orderId, lines: cancelledLines, refund, newTotal });
}
