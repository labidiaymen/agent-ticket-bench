package dev.orderhub.orders;

import dev.orderhub.catalog.Product;
import dev.orderhub.catalog.ProductCatalog;
import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import dev.orderhub.common.IdGenerator;
import dev.orderhub.common.Money;
import dev.orderhub.events.EventBus;
import dev.orderhub.inventory.InventoryService;
import dev.orderhub.payments.Payment;
import dev.orderhub.payments.PaymentService;
import dev.orderhub.pricing.PriceBreakdown;
import dev.orderhub.pricing.PricingItem;
import dev.orderhub.pricing.PricingService;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The order lifecycle.
 *
 * <p>Every operation validates first, then calls the payment gateway (the only step that can
 * fail for reasons outside this service), then changes state. A refused operation leaves
 * orders, stock, payments and the event stream untouched.
 */
public final class OrderService {

    private final OrderRepository orders;
    private final ProductCatalog catalog;
    private final InventoryService inventory;
    private final PricingService pricing;
    private final PaymentService payments;
    private final EventBus eventBus;
    private final IdGenerator ids;

    public OrderService(OrderRepository orders, ProductCatalog catalog, InventoryService inventory,
                        PricingService pricing, PaymentService payments, EventBus eventBus, IdGenerator ids) {
        this.orders = orders;
        this.catalog = catalog;
        this.inventory = inventory;
        this.pricing = pricing;
        this.payments = payments;
        this.eventBus = eventBus;
        this.ids = ids;
    }

    public Order createDraft(String customerId, String region) {
        pricing.ensureRegion(region);
        Order order = new Order(ids.next("ORD"), customerId, region);
        orders.save(order);
        eventBus.publish(new OrderCreated(order.id(), customerId, region));
        return order;
    }

    /** Adds units of a product to a draft. Adding a SKU already on the order increases its line. */
    public Order addLine(String orderId, String sku, int quantity) {
        Order order = orders.get(orderId);
        requireStatus(order, OrderStatus.DRAFT);
        if (quantity <= 0) {
            throw new DomainException(ErrorCode.INVALID_QUANTITY, "quantity must be positive, got " + quantity);
        }
        Product product = catalog.get(sku);
        order.addOrIncrease(sku, quantity, product.unitPrice());
        return order;
    }

    /** The price the order would have if confirmed now. Changes nothing. */
    public PriceBreakdown quote(String orderId) {
        Order order = orders.get(orderId);
        return pricing.price(pricingItems(order), order.region());
    }

    public Order confirm(String orderId) {
        Order order = orders.get(orderId);
        requireStatus(order, OrderStatus.DRAFT);
        if (order.lines().isEmpty()) {
            throw new DomainException(ErrorCode.EMPTY_ORDER, "order " + orderId + " has no lines");
        }
        Map<String, Integer> quantities = quantitiesBySku(order);
        inventory.ensureAvailable(quantities);
        PriceBreakdown breakdown = pricing.price(pricingItems(order), order.region());

        payments.capture(orderId, breakdown.total());
        inventory.reserve(orderId, quantities);
        order.setPricing(breakdown);
        order.moveTo(OrderStatus.CONFIRMED);
        eventBus.publish(new OrderConfirmed(orderId, breakdown.total()));
        return order;
    }

    public Order ship(String orderId, String sku, int quantity) {
        Order order = orders.get(orderId);
        requireStatus(order, OrderStatus.CONFIRMED, OrderStatus.PARTIALLY_SHIPPED);
        if (quantity <= 0) {
            throw new DomainException(ErrorCode.INVALID_QUANTITY, "quantity must be positive, got " + quantity);
        }
        OrderLine line = order.line(sku);
        if (quantity > line.unshippedQuantity()) {
            throw new DomainException(ErrorCode.SHIPMENT_EXCEEDS_REMAINING,
                    "line " + sku + " has " + line.unshippedQuantity() + " left to ship, " + quantity + " requested");
        }

        inventory.commitShipment(orderId, sku, quantity);
        line.recordShipment(quantity);
        eventBus.publish(new OrderLineShipped(orderId, sku, quantity));
        if (order.isFullyShipped()) {
            order.moveTo(OrderStatus.SHIPPED);
            eventBus.publish(new OrderShipped(orderId));
        } else {
            order.moveTo(OrderStatus.PARTIALLY_SHIPPED);
        }
        return order;
    }

    /**
     * Cancels a whole order. A draft is simply closed. A confirmed order gets back everything it
     * paid and its stock is released. Orders that have started shipping cannot be cancelled.
     */
    public Order cancel(String orderId) {
        Order order = orders.get(orderId);
        requireStatus(order, OrderStatus.DRAFT, OrderStatus.CONFIRMED);
        Money refund = Money.ZERO;
        if (order.status() == OrderStatus.CONFIRMED) {
            Payment payment = payments.paymentFor(orderId);
            refund = payment.net();
            if (refund.isPositive()) {
                payments.refund(orderId, refund);
            }
            inventory.releaseAll(orderId);
        }
        order.moveTo(OrderStatus.CANCELLED);
        eventBus.publish(new OrderCancelled(orderId, refund));
        return order;
    }

    /**
     * Cancels some units of some lines of a confirmed or partially shipped order and refunds the
     * difference between the current total and the total of what the customer keeps.
     *
     * @return the refund
     */
    public Money cancelLines(String orderId, List<LineCancellation> cancellations) {
        Order order = orders.get(orderId);
        requireStatus(order, OrderStatus.CONFIRMED, OrderStatus.PARTIALLY_SHIPPED);
        for (LineCancellation cancellation : cancellations) {
            if (cancellation.quantity() <= 0) {
                throw new DomainException(ErrorCode.INVALID_QUANTITY,
                        "quantity must be positive, got " + cancellation.quantity());
            }
            OrderLine line = order.line(cancellation.sku());
            if (cancellation.quantity() > line.keptQuantity()) {
                throw new DomainException(ErrorCode.CANCEL_EXCEEDS_REMAINING,
                        "line " + line.sku() + " has " + line.keptQuantity() + " units, " + cancellation.quantity() + " to cancel");
            }
            if (cancellation.quantity() > line.unshippedQuantity()) {
                throw new DomainException(ErrorCode.CANCEL_SHIPPED_UNITS,
                        "line " + line.sku() + " has " + line.unshippedQuantity() + " units left to ship, "
                                + cancellation.quantity() + " to cancel");
            }
        }

        Map<String, Integer> cancelledBySku = new LinkedHashMap<>();
        for (LineCancellation cancellation : cancellations) {
            cancelledBySku.merge(cancellation.sku(), cancellation.quantity(), Integer::sum);
        }
        List<PricingItem> kept = new ArrayList<>();
        for (OrderLine line : order.lines()) {
            int keptQuantity = line.keptQuantity() - cancelledBySku.getOrDefault(line.sku(), 0);
            kept.add(new PricingItem(line.sku(), keptQuantity, line.unitPrice()));
        }
        PriceBreakdown repriced = pricing.price(kept, order.region());
        Money refund = order.total().minus(repriced.total());

        if (refund.isPositive()) {
            payments.refund(orderId, refund);
        }
        for (Map.Entry<String, Integer> entry : cancelledBySku.entrySet()) {
            inventory.release(orderId, entry.getKey(), entry.getValue());
            order.line(entry.getKey()).recordCancellation(entry.getValue());
        }
        order.setPricing(repriced);
        eventBus.publish(new OrderLinesCancelled(orderId, List.copyOf(cancellations), refund, repriced.total()));

        if (order.isFullyShipped()) {
            if (order.hasShippedUnits()) {
                order.moveTo(OrderStatus.SHIPPED);
                eventBus.publish(new OrderShipped(orderId));
            } else {
                order.moveTo(OrderStatus.CANCELLED);
                eventBus.publish(new OrderCancelled(orderId, refund));
            }
        }
        return refund;
    }

    public Order get(String orderId) {
        return orders.get(orderId);
    }

    private static void requireStatus(Order order, OrderStatus... allowed) {
        for (OrderStatus status : allowed) {
            if (order.status() == status) {
                return;
            }
        }
        throw new DomainException(ErrorCode.INVALID_ORDER_STATE,
                "order " + order.id() + " is " + order.status() + ", expected one of " + List.of(allowed));
    }

    private static Map<String, Integer> quantitiesBySku(Order order) {
        Map<String, Integer> quantities = new LinkedHashMap<>();
        for (OrderLine line : order.lines()) {
            quantities.put(line.sku(), line.quantity());
        }
        return quantities;
    }

    private static List<PricingItem> pricingItems(Order order) {
        List<PricingItem> items = new ArrayList<>();
        for (OrderLine line : order.lines()) {
            items.add(new PricingItem(line.sku(), line.keptQuantity(), line.unitPrice()));
        }
        return items;
    }
}
