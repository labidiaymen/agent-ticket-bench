package dev.orderhub.orders;

/** A request to cancel some units of one order line. */
public record LineCancellation(String sku, int quantity) {
}
