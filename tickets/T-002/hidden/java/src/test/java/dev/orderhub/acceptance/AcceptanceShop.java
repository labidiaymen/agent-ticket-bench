package dev.orderhub.acceptance;

import dev.orderhub.catalog.ProductCatalog;
import dev.orderhub.common.IdGenerator;
import dev.orderhub.common.Money;
import dev.orderhub.events.EventBus;
import dev.orderhub.events.EventRecorder;
import dev.orderhub.inventory.InventoryService;
import dev.orderhub.orders.Order;
import dev.orderhub.orders.OrderLine;
import dev.orderhub.orders.OrderRepository;
import dev.orderhub.orders.OrderService;
import dev.orderhub.payments.FakePaymentGateway;
import dev.orderhub.payments.PaymentService;
import dev.orderhub.pricing.PricingService;
import dev.orderhub.pricing.QuantityDiscountPromotion;
import dev.orderhub.pricing.TaxTable;
import java.util.List;

/**
 * Acceptance fixture for T-002. Self-contained: it depends only on production code.
 *
 * MUG 12.50 buy 3 get 10% (NORTH 2, SOUTH 10); TEE 19.99 buy 3 get 15% (NORTH 10);
 * CAP 8.99 (NORTH 5, SOUTH 5). Orders are in FR, 20% tax.
 */
final class AcceptanceShop {

    static final String NORTH = "WH-NORTH";
    static final String SOUTH = "WH-SOUTH";
    private static final List<String> SKUS = List.of("MUG", "TEE", "CAP");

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

    Order draft(Object... skuAndQuantity) {
        Order order = orders.createDraft("CUST-1", "FR");
        for (int index = 0; index < skuAndQuantity.length; index += 2) {
            orders.addLine(order.id(), (String) skuAndQuantity[index], (Integer) skuAndQuantity[index + 1]);
        }
        return order;
    }

    Order confirmed(Object... skuAndQuantity) {
        return orders.confirm(draft(skuAndQuantity).id());
    }

    /** Everything a refused request must leave untouched, as one comparable string. */
    String snapshot(Order order) {
        StringBuilder state = new StringBuilder();
        state.append("status=").append(order.status()).append(" total=").append(order.total().cents());
        for (OrderLine line : order.lines()) {
            state.append(" line=").append(line.sku()).append('/').append(line.quantity())
                    .append('/').append(line.shippedQuantity()).append('/').append(line.cancelledQuantity())
                    .append('/').append(line.unshippedQuantity());
        }
        for (String warehouse : List.of(NORTH, SOUTH)) {
            for (String sku : SKUS) {
                state.append(" stock=").append(warehouse).append('/').append(sku).append('/')
                        .append(inventory.onHandIn(warehouse, sku)).append('/').append(inventory.reservedIn(warehouse, sku));
            }
        }
        state.append(" reservations=").append(inventory.reservationsFor(order.id()));
        state.append(" refunds=").append(gateway.refunds().size());
        if (payments.hasPayment(order.id())) {
            state.append(" paid=").append(payments.paymentFor(order.id()).net().cents());
        }
        return state.toString();
    }
}
