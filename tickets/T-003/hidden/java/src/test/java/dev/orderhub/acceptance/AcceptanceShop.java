package dev.orderhub.acceptance;

import dev.orderhub.catalog.ProductCatalog;
import dev.orderhub.common.IdGenerator;
import dev.orderhub.common.Money;
import dev.orderhub.events.EventBus;
import dev.orderhub.events.EventRecorder;
import dev.orderhub.inventory.InventoryService;
import dev.orderhub.orders.Order;
import dev.orderhub.orders.OrderRepository;
import dev.orderhub.orders.OrderService;
import dev.orderhub.payments.FakePaymentGateway;
import dev.orderhub.payments.PaymentService;
import dev.orderhub.pricing.PricingService;
import dev.orderhub.pricing.QuantityDiscountPromotion;
import dev.orderhub.pricing.TaxTable;

/**
 * Acceptance fixture for T-003. Self-contained: it depends only on production code.
 *
 * MUG 12.50 buy 3 get 10% (NORTH 2, SOUTH 10); TEE 19.99 buy 3 get 15% (NORTH 10);
 * CAP 8.99 (NORTH 5, SOUTH 5). Tax: FR 20%, DE 19%.
 */
final class AcceptanceShop {

    static final String NORTH = "WH-NORTH";
    static final String SOUTH = "WH-SOUTH";

    final EventBus eventBus = new EventBus();
    final EventRecorder events = EventRecorder.attachedTo(eventBus);
    final ProductCatalog catalog = new ProductCatalog();
    final InventoryService inventory = new InventoryService(eventBus);
    final PricingService pricing = new PricingService(new TaxTable().withRate("FR", 2000).withRate("DE", 1900));
    final FakePaymentGateway gateway = new FakePaymentGateway();
    final PaymentService payments = new PaymentService(gateway, eventBus);
    final OrderService orders = new OrderService(
            new OrderRepository(), catalog, inventory, pricing, payments, eventBus, new IdGenerator());

    AcceptanceShop() {
        catalog.add("MUG", "Enamel mug", Money.ofCents(1250));
        catalog.add("TEE", "Logo tee", Money.ofCents(1999));
        catalog.add("CAP", "Cotton cap", Money.ofCents(899));
        pricing.addPromotion(new QuantityDiscountPromotion("MUG", 3, 1000));
        pricing.addPromotion(new QuantityDiscountPromotion("TEE", 3, 1500));
        inventory.addWarehouse(NORTH);
        inventory.addWarehouse(SOUTH);
        inventory.receive(NORTH, "MUG", 2);
        inventory.receive(SOUTH, "MUG", 10);
        inventory.receive(NORTH, "TEE", 10);
        inventory.receive(NORTH, "CAP", 5);
        inventory.receive(SOUTH, "CAP", 5);
    }

    /** A draft in the given region, lines given as SKU and quantity pairs. */
    Order draft(String region, Object... skuAndQuantity) {
        Order order = orders.createDraft("CUST-1", region);
        for (int index = 0; index < skuAndQuantity.length; index += 2) {
            orders.addLine(order.id(), (String) skuAndQuantity[index], (Integer) skuAndQuantity[index + 1]);
        }
        return order;
    }

    Order confirmed(String region, Object... skuAndQuantity) {
        return orders.confirm(draft(region, skuAndQuantity).id());
    }

    long captured(Order order) {
        return payments.paymentFor(order.id()).captured().cents();
    }
}
