package dev.orderhub.support;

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
 * A fully wired service with a small, known catalog.
 *
 * <pre>
 * MUG  12.50  buy 3, get 10% off the line   WH-NORTH 2,  WH-SOUTH 10
 * TEE  19.99  buy 3, get 15% off the line   WH-NORTH 10
 * CAP   8.99  no promotion                  WH-NORTH 5,  WH-SOUTH 5
 * Tax: FR 20%, DE 19%
 * </pre>
 */
public final class TestShop {

    public static final String NORTH = "WH-NORTH";
    public static final String SOUTH = "WH-SOUTH";

    public final EventBus eventBus = new EventBus();
    public final EventRecorder events = EventRecorder.attachedTo(eventBus);
    public final ProductCatalog catalog = new ProductCatalog();
    public final InventoryService inventory = new InventoryService(eventBus);
    public final TaxTable taxTable = new TaxTable().withRate("FR", 2000).withRate("DE", 1900);
    public final PricingService pricing = new PricingService(taxTable);
    public final FakePaymentGateway gateway = new FakePaymentGateway();
    public final PaymentService payments = new PaymentService(gateway, eventBus);
    public final OrderRepository orderRepository = new OrderRepository();
    public final OrderService orders = new OrderService(
            orderRepository, catalog, inventory, pricing, payments, eventBus, new IdGenerator());

    public TestShop() {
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

    /** Creates a draft in FR with the given lines, given as SKU and quantity pairs. */
    public Order draft(Object... skuAndQuantity) {
        Order order = orders.createDraft("CUST-1", "FR");
        for (int index = 0; index < skuAndQuantity.length; index += 2) {
            orders.addLine(order.id(), (String) skuAndQuantity[index], (Integer) skuAndQuantity[index + 1]);
        }
        return order;
    }

    public Order confirmed(Object... skuAndQuantity) {
        return orders.confirm(draft(skuAndQuantity).id());
    }
}
