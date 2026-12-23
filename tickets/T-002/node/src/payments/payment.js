import { Money } from '../common/money.js';

/** What the service knows about the payment of one order. */
export class Payment {
  #refunded = Money.ZERO;

  constructor(orderId, paymentId, captured) {
    this.orderId = orderId;
    this.paymentId = paymentId;
    this.captured = captured;
  }

  get refunded() {
    return this.#refunded;
  }

  /** Captured minus refunded: what the customer has paid and not got back. */
  get net() {
    return this.captured.minus(this.#refunded);
  }

  /** Called by PaymentService only. */
  recordRefund(amount) {
    this.#refunded = this.#refunded.plus(amount);
  }
}
