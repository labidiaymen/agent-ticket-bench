package dev.orderhub.orders;

import dev.orderhub.common.Money;

/** One SKU on an order. The unit price is fixed when the line is first added. */
public final class OrderLine {

    private final String sku;
    private final Money unitPrice;
    private int quantity;
    private int shippedQuantity;
    private int cancelledQuantity;

    OrderLine(String sku, int quantity, Money unitPrice) {
        this.sku = sku;
        this.quantity = quantity;
        this.unitPrice = unitPrice;
    }

    public String sku() {
        return sku;
    }

    /** The quantity ordered. */
    public int quantity() {
        return quantity;
    }

    public Money unitPrice() {
        return unitPrice;
    }

    public int shippedQuantity() {
        return shippedQuantity;
    }

    public int cancelledQuantity() {
        return cancelledQuantity;
    }

    /** Units the customer keeps: shipped plus still to ship. */
    public int keptQuantity() {
        return quantity - cancelledQuantity;
    }

    /** Units still to ship. */
    public int unshippedQuantity() {
        return quantity - shippedQuantity - cancelledQuantity;
    }

    void increaseQuantity(int additional) {
        quantity += additional;
    }

    void recordShipment(int shipped) {
        shippedQuantity += shipped;
    }

    void recordCancellation(int cancelled) {
        cancelledQuantity += cancelled;
    }
}
