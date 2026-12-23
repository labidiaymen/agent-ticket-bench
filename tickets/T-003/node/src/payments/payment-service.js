import { DomainError } from '../common/domain-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { Payment } from './payment.js';
import { paymentCaptured, paymentRefunded } from './payment-events.js';

/** One payment per order, captured at confirmation and refunded in one or more steps. */
export class PaymentService {
  #gateway;
  #eventBus;
  #paymentsByOrder = new Map();

  constructor(gateway, eventBus) {
    this.#gateway = gateway;
    this.#eventBus = eventBus;
  }

  capture(orderId, amount) {
    const paymentId = this.#gateway.capture(orderId, amount);
    const payment = new Payment(orderId, paymentId, amount);
    this.#paymentsByOrder.set(orderId, payment);
    this.#eventBus.publish(paymentCaptured(orderId, paymentId, amount));
    return payment;
  }

  /** Refunds through the gateway. If the gateway refuses, nothing is recorded and no event is emitted. */
  refund(orderId, amount) {
    const payment = this.paymentFor(orderId);
    if (amount.isGreaterThan(payment.net)) {
      throw new DomainError(
        ErrorCode.REFUND_EXCEEDS_CAPTURED,
        `refund of ${amount} exceeds the ${payment.net} paid for ${orderId}`,
      );
    }
    const refundId = this.#gateway.refund(payment.paymentId, amount);
    payment.recordRefund(amount);
    this.#eventBus.publish(paymentRefunded(orderId, payment.paymentId, refundId, amount));
    return payment;
  }

  hasPayment(orderId) {
    return this.#paymentsByOrder.has(orderId);
  }

  paymentFor(orderId) {
    const payment = this.#paymentsByOrder.get(orderId);
    if (!payment) {
      throw new DomainError(ErrorCode.PAYMENT_NOT_FOUND, `no payment for order ${orderId}`);
    }
    return payment;
  }
}
