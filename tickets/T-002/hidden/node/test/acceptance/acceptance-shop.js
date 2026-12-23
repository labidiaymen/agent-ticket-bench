import assert from 'node:assert/strict';
import {
  EventBus,
  EventRecorder,
  FakePaymentGateway,
  IdGenerator,
  InventoryService,
  Money,
  OrderRepository,
  OrderService,
  PaymentService,
  PricingService,
  ProductCatalog,
  QuantityDiscountPromotion,
  TaxTable,
} from '../../src/index.js';

export const NORTH = 'WH-NORTH';
export const SOUTH = 'WH-SOUTH';
const SKUS = ['MUG', 'TEE', 'CAP'];

export function codeOf(action) {
  try {
    action();
  } catch (error) {
    assert.equal(error.name, 'DomainError', `expected a DomainError, got ${error}`);
    return error.code;
  }
  assert.fail('expected a DomainError');
}

/**
 * Acceptance fixture for T-002. Self-contained: it depends only on production code.
 * MUG 12.50 buy 3 get 10% (NORTH 2, SOUTH 10); TEE 19.99 buy 3 get 15% (NORTH 10);
 * CAP 8.99 (NORTH 5, SOUTH 5). Orders are in FR, 20% tax.
 */
export class AcceptanceShop {
  constructor() {
    this.eventBus = new EventBus();
    this.events = EventRecorder.attachedTo(this.eventBus);
    this.catalog = new ProductCatalog();
    this.inventory = new InventoryService(this.eventBus);
    this.pricing = new PricingService(new TaxTable().withRate('FR', 2000).withRate('DE', 1900));
    this.gateway = new FakePaymentGateway();
    this.payments = new PaymentService(this.gateway, this.eventBus);
    this.orders = new OrderService({
      orders: new OrderRepository(),
      catalog: this.catalog,
      inventory: this.inventory,
      pricing: this.pricing,
      payments: this.payments,
      eventBus: this.eventBus,
      ids: new IdGenerator(),
    });

    this.catalog.add('MUG', 'Enamel mug', Money.ofCents(1250));
    this.catalog.add('TEE', 'Logo tee', Money.ofCents(1999));
    this.catalog.add('CAP', 'Cotton cap', Money.ofCents(899));
    this.pricing.addPromotion(new QuantityDiscountPromotion('MUG', 3, 1000));
    this.pricing.addPromotion(new QuantityDiscountPromotion('TEE', 3, 1500));
    this.inventory.addWarehouse(NORTH);
    this.inventory.addWarehouse(SOUTH);
    this.inventory.receive(NORTH, 'MUG', 2);
    this.inventory.receive(SOUTH, 'MUG', 10);
    this.inventory.receive(NORTH, 'TEE', 10);
    this.inventory.receive(NORTH, 'CAP', 5);
    this.inventory.receive(SOUTH, 'CAP', 5);
  }

  draft(...lines) {
    const order = this.orders.createDraft('CUST-1', 'FR');
    for (const [sku, quantity] of lines) {
      this.orders.addLine(order.id, sku, quantity);
    }
    return order;
  }

  confirmed(...lines) {
    return this.orders.confirm(this.draft(...lines).id);
  }

  /** Everything a refused request must leave untouched, as one comparable string. */
  snapshot(order) {
    const parts = [`status=${order.status}`, `total=${order.total.cents}`];
    for (const line of order.lines) {
      parts.push(
        `line=${line.sku}/${line.quantity}/${line.shippedQuantity}/${line.cancelledQuantity}/${line.unshippedQuantity}`,
      );
    }
    for (const warehouse of [NORTH, SOUTH]) {
      for (const sku of SKUS) {
        parts.push(
          `stock=${warehouse}/${sku}/${this.inventory.onHandIn(warehouse, sku)}/${this.inventory.reservedIn(warehouse, sku)}`,
        );
      }
    }
    const reservations = this.inventory
      .reservationsFor(order.id)
      .map((held) => `${held.sku}@${held.warehouseId}x${held.quantity}`);
    parts.push(`reservations=${reservations.join(',')}`);
    parts.push(`refunds=${this.gateway.refunds().length}`);
    if (this.payments.hasPayment(order.id)) {
      parts.push(`paid=${this.payments.paymentFor(order.id).net.cents}`);
    }
    return parts.join(' ');
  }
}
