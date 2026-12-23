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

/** Cents as a plain number, with -0 read as 0. */
export const centsOf = (money) => money.cents + 0;

/**
 * Acceptance fixture for T-003. Self-contained: it depends only on production code.
 * MUG 12.50 buy 3 get 10% (NORTH 2, SOUTH 10); TEE 19.99 buy 3 get 15% (NORTH 10);
 * CAP 8.99 (NORTH 5, SOUTH 5). Tax: FR 20%, DE 19%.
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

  /** A draft in the given region with [sku, quantity] lines. */
  draft(region, ...lines) {
    const order = this.orders.createDraft('CUST-1', region);
    for (const [sku, quantity] of lines) {
      this.orders.addLine(order.id, sku, quantity);
    }
    return order;
  }

  confirmed(region, ...lines) {
    return this.orders.confirm(this.draft(region, ...lines).id);
  }

  captured(order) {
    return centsOf(this.payments.paymentFor(order.id).captured);
  }
}
