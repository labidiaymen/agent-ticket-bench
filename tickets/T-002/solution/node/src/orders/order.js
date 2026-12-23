import { DomainError } from '../common/domain-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { Money } from '../common/money.js';
import { OrderLine } from './order-line.js';
import { OrderStatus } from './order-status.js';

/** An order and its lines. State changes go through OrderService. */
export class Order {
  #linesBySku = new Map();
  #status = OrderStatus.DRAFT;
  #pricing = null;

  constructor(id, customerId, region) {
    this.id = id;
    this.customerId = customerId;
    this.region = region;
  }

  get status() {
    return this.#status;
  }

  get lines() {
    return [...this.#linesBySku.values()];
  }

  hasLine(sku) {
    return this.#linesBySku.has(sku);
  }

  line(sku) {
    const found = this.#linesBySku.get(sku);
    if (!found) {
      throw new DomainError(ErrorCode.ORDER_LINE_NOT_FOUND, `order ${this.id} has no line ${sku}`);
    }
    return found;
  }

  /** The price agreed at confirmation, or null for a draft. */
  get pricing() {
    return this.#pricing;
  }

  /** The amount the customer owes for this order: zero until it is confirmed. */
  get total() {
    return this.#pricing ? this.#pricing.total : Money.ZERO;
  }

  get hasShippedUnits() {
    return this.lines.some((line) => line.shippedQuantity > 0);
  }

  get isFullyShipped() {
    return this.lines.every((line) => line.unshippedQuantity === 0);
  }

  /** Called by OrderService only. */
  addOrIncrease(sku, quantity, unitPrice) {
    const existing = this.#linesBySku.get(sku);
    if (existing) {
      existing.increaseQuantity(quantity);
    } else {
      this.#linesBySku.set(sku, new OrderLine(sku, quantity, unitPrice));
    }
  }

  /** Called by OrderService only. */
  setPricing(pricing) {
    this.#pricing = pricing;
  }

  /** Called by OrderService only. */
  moveTo(status) {
    this.#status = status;
  }
}
