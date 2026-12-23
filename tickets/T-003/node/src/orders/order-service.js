import { DomainError } from '../common/domain-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { Money } from '../common/money.js';
import { Order } from './order.js';
import { OrderStatus } from './order-status.js';
import { orderCancelled, orderConfirmed, orderCreated, orderLineShipped, orderShipped } from './order-events.js';

/**
 * The order lifecycle.
 *
 * Every operation validates first, then calls the payment gateway (the only step that can fail
 * for reasons outside this service), then changes state. A refused operation leaves orders,
 * stock, payments and the event stream untouched.
 */
export class OrderService {
  #orders;
  #catalog;
  #inventory;
  #pricing;
  #payments;
  #eventBus;
  #ids;

  constructor({ orders, catalog, inventory, pricing, payments, eventBus, ids }) {
    this.#orders = orders;
    this.#catalog = catalog;
    this.#inventory = inventory;
    this.#pricing = pricing;
    this.#payments = payments;
    this.#eventBus = eventBus;
    this.#ids = ids;
  }

  createDraft(customerId, region) {
    this.#pricing.ensureRegion(region);
    const order = new Order(this.#ids.next('ORD'), customerId, region);
    this.#orders.save(order);
    this.#eventBus.publish(orderCreated(order.id, customerId, region));
    return order;
  }

  /** Adds units of a product to a draft. Adding a SKU already on the order increases its line. */
  addLine(orderId, sku, quantity) {
    const order = this.#orders.get(orderId);
    requireStatus(order, OrderStatus.DRAFT);
    requirePositive(quantity);
    const product = this.#catalog.get(sku);
    order.addOrIncrease(sku, quantity, product.unitPrice);
    return order;
  }

  /** The price the order would have if confirmed now. Changes nothing. */
  quote(orderId) {
    const order = this.#orders.get(orderId);
    return this.#pricing.price(pricingItems(order), order.region);
  }

  confirm(orderId) {
    const order = this.#orders.get(orderId);
    requireStatus(order, OrderStatus.DRAFT);
    if (order.lines.length === 0) {
      throw new DomainError(ErrorCode.EMPTY_ORDER, `order ${orderId} has no lines`);
    }
    const quantities = order.lines.map((line) => ({ sku: line.sku, quantity: line.quantity }));
    this.#inventory.ensureAvailable(quantities);
    const breakdown = this.#pricing.price(pricingItems(order), order.region);

    this.#payments.capture(orderId, breakdown.total);
    this.#inventory.reserve(orderId, quantities);
    order.setPricing(breakdown);
    order.moveTo(OrderStatus.CONFIRMED);
    this.#eventBus.publish(orderConfirmed(orderId, breakdown.total));
    return order;
  }

  ship(orderId, sku, quantity) {
    const order = this.#orders.get(orderId);
    requireStatus(order, OrderStatus.CONFIRMED, OrderStatus.PARTIALLY_SHIPPED);
    requirePositive(quantity);
    const line = order.line(sku);
    if (quantity > line.unshippedQuantity) {
      throw new DomainError(
        ErrorCode.SHIPMENT_EXCEEDS_REMAINING,
        `line ${sku} has ${line.unshippedQuantity} left to ship, ${quantity} requested`,
      );
    }

    this.#inventory.commitShipment(orderId, sku, quantity);
    line.recordShipment(quantity);
    this.#eventBus.publish(orderLineShipped(orderId, sku, quantity));
    if (order.isFullyShipped) {
      order.moveTo(OrderStatus.SHIPPED);
      this.#eventBus.publish(orderShipped(orderId));
    } else {
      order.moveTo(OrderStatus.PARTIALLY_SHIPPED);
    }
    return order;
  }

  /**
   * Cancels a whole order. A draft is simply closed. A confirmed order gets back everything it
   * paid and its stock is released. Orders that have started shipping cannot be cancelled.
   */
  cancel(orderId) {
    const order = this.#orders.get(orderId);
    requireStatus(order, OrderStatus.DRAFT, OrderStatus.CONFIRMED);
    let refund = Money.ZERO;
    if (order.status === OrderStatus.CONFIRMED) {
      refund = this.#payments.paymentFor(orderId).net;
      if (refund.isPositive) {
        this.#payments.refund(orderId, refund);
      }
      this.#inventory.releaseAll(orderId);
    }
    order.moveTo(OrderStatus.CANCELLED);
    this.#eventBus.publish(orderCancelled(orderId, refund));
    return order;
  }

  get(orderId) {
    return this.#orders.get(orderId);
  }
}

function requireStatus(order, ...allowed) {
  if (!allowed.includes(order.status)) {
    throw new DomainError(
      ErrorCode.INVALID_ORDER_STATE,
      `order ${order.id} is ${order.status}, expected one of ${allowed.join(', ')}`,
    );
  }
}

function requirePositive(quantity) {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new DomainError(ErrorCode.INVALID_QUANTITY, `quantity must be a positive integer, got ${quantity}`);
  }
}

function pricingItems(order) {
  return order.lines.map((line) => ({ sku: line.sku, quantity: line.quantity, unitPrice: line.unitPrice }));
}
