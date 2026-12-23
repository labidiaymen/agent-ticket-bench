package dev.orderhub.orders;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import dev.orderhub.common.Money;
import dev.orderhub.pricing.PriceBreakdown;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** An order and its lines. State changes go through {@link OrderService}. */
public final class Order {

    private final String id;
    private final String customerId;
    private final String region;
    private final Map<String, OrderLine> linesBySku = new LinkedHashMap<>();
    private OrderStatus status = OrderStatus.DRAFT;
    private PriceBreakdown pricing;

    Order(String id, String customerId, String region) {
        this.id = id;
        this.customerId = customerId;
        this.region = region;
    }

    public String id() {
        return id;
    }

    public String customerId() {
        return customerId;
    }

    public String region() {
        return region;
    }

    public OrderStatus status() {
        return status;
    }

    public List<OrderLine> lines() {
        return new ArrayList<>(linesBySku.values());
    }

    public boolean hasLine(String sku) {
        return linesBySku.containsKey(sku);
    }

    public OrderLine line(String sku) {
        OrderLine line = linesBySku.get(sku);
        if (line == null) {
            throw new DomainException(ErrorCode.ORDER_LINE_NOT_FOUND, "order " + id + " has no line " + sku);
        }
        return line;
    }

    /** The price agreed at confirmation, or null for a draft. */
    public PriceBreakdown pricing() {
        return pricing;
    }

    /** The amount the customer owes for this order: zero until it is confirmed. */
    public Money total() {
        return pricing == null ? Money.ZERO : pricing.total();
    }

    public boolean hasShippedUnits() {
        return linesBySku.values().stream().anyMatch(line -> line.shippedQuantity() > 0);
    }

    public boolean isFullyShipped() {
        return linesBySku.values().stream().allMatch(line -> line.unshippedQuantity() == 0);
    }

    void addOrIncrease(String sku, int quantity, Money unitPrice) {
        OrderLine existing = linesBySku.get(sku);
        if (existing == null) {
            linesBySku.put(sku, new OrderLine(sku, quantity, unitPrice));
        } else {
            existing.increaseQuantity(quantity);
        }
    }

    void setPricing(PriceBreakdown newPricing) {
        pricing = newPricing;
    }

    void moveTo(OrderStatus newStatus) {
        status = newStatus;
    }
}
