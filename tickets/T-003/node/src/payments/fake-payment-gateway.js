import { DomainError } from '../common/domain-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { IdGenerator } from '../common/id-generator.js';
import { Money } from '../common/money.js';

/**
 * An in-memory payment gateway for development and tests. It can be told to decline the next call.
 *
 * A gateway exposes capture(reference, amount) -> paymentId and refund(paymentId, amount) -> refundId,
 * and throws DomainError(PAYMENT_DECLINED) on refusal.
 */
export class FakePaymentGateway {
  #ids = new IdGenerator();
  #capturedByPayment = new Map();
  #refunds = [];
  #declineNextCapture = false;
  #declineNextRefund = false;

  declineNextCapture() {
    this.#declineNextCapture = true;
  }

  declineNextRefund() {
    this.#declineNextRefund = true;
  }

  capture(reference, amount) {
    requirePositive(amount);
    if (this.#declineNextCapture) {
      this.#declineNextCapture = false;
      throw new DomainError(ErrorCode.PAYMENT_DECLINED, `capture for ${reference} declined`);
    }
    const paymentId = this.#ids.next('PAY');
    this.#capturedByPayment.set(paymentId, amount);
    return paymentId;
  }

  refund(paymentId, amount) {
    requirePositive(amount);
    const captured = this.#capturedByPayment.get(paymentId);
    if (!captured) {
      throw new DomainError(ErrorCode.PAYMENT_NOT_FOUND, `no payment ${paymentId}`);
    }
    if (this.#declineNextRefund) {
      this.#declineNextRefund = false;
      throw new DomainError(ErrorCode.PAYMENT_DECLINED, `refund on ${paymentId} declined`);
    }
    const refundable = captured.minus(this.refundedAmount(paymentId));
    if (amount.isGreaterThan(refundable)) {
      throw new DomainError(
        ErrorCode.REFUND_EXCEEDS_CAPTURED,
        `refund of ${amount} exceeds the ${refundable} left on ${paymentId}`,
      );
    }
    const refund = Object.freeze({ refundId: this.#ids.next('REF'), paymentId, amount });
    this.#refunds.push(refund);
    return refund.refundId;
  }

  capturedAmount(paymentId) {
    return this.#capturedByPayment.get(paymentId) ?? Money.ZERO;
  }

  refundedAmount(paymentId) {
    return this.#refunds
      .filter((refund) => refund.paymentId === paymentId)
      .reduce((total, refund) => total.plus(refund.amount), Money.ZERO);
  }

  /** Every refund made, as frozen { refundId, paymentId, amount }. */
  refunds() {
    return [...this.#refunds];
  }
}

function requirePositive(amount) {
  if (!amount.isPositive) {
    throw new DomainError(ErrorCode.INVALID_AMOUNT, `amount must be positive, got ${amount}`);
  }
}
