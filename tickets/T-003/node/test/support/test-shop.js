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

/** Runs the action and returns the code of the DomainError it throws. */
export function codeOf(action) {
  try {
    action();
  } catch (error) {
    assert.equal(error.name, 'DomainError', `expected a DomainError, got ${error}`);
    return error.code;
  }
  assert.fail('expected a DomainError');
}

export const cents = (amount) => Money.ofCents(amount);

/**
 * A fully wired service with a small, known catalog.
 *
 * MUG  12.50  buy 3, get 10% off the line   WH-NORTH 2,  WH-SOUTH 10
 * TEE  19.99  buy 3, get 15% off the line   WH-NORTH 10
 * CAP   8.99  no promotion                  WH-NORTH 5,  WH-SOUTH 5
 * Tax: FR 20%, DE 19%
 */
export class TestShop {
  constructor() {
    this.eventBus = new EventBus();
    this.events = EventRecorder.attachedTo(this.eventBus);
    this.catalog = new ProductCatalog();
    this.inventory = new InventoryService(this.eventBus);
    this.taxTable = new TaxTable().withRate('FR', 2000).withRate('DE', 1900);
    this.pricing = new PricingService(this.taxTable);
    this.gateway = new FakePaymentGateway();
    this.payments = new PaymentService(this.gateway, this.eventBus);
    this.orderRepository = new OrderRepository();
    this.orders = new OrderService({
      orders: this.orderRepository,
      catalog: this.catalog,
      inventory: this.inventory,
      pricing: this.pricing,
      payments: this.payments,
      eventBus: this.eventBus,
      ids: new IdGenerator(),
    });

    this.catalog.add('MUG', 'Enamel mug', cents(1250));
    this.catalog.add('TEE', 'Logo tee', cents(1999));
    this.catalog.add('CAP', 'Cotton cap', cents(899));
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

  /** Creates a draft in FR with the given lines, as [sku, quantity] pairs. */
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
}
