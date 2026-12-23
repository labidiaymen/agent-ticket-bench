import { domainEvent } from '../events/event-bus.js';

export function paymentCaptured(orderId, paymentId, amount) {
  return domainEvent('PaymentCaptured', { orderId, paymentId, amount });
}

export function paymentRefunded(orderId, paymentId, refundId, amount) {
  return domainEvent('PaymentRefunded', { orderId, paymentId, refundId, amount });
}
