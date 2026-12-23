package dev.orderhub.orders;

/**
 * DRAFT -> CONFIRMED -> PARTIALLY_SHIPPED -> SHIPPED, and DRAFT or CONFIRMED -> CANCELLED.
 */
public enum OrderStatus {
    DRAFT,
    CONFIRMED,
    PARTIALLY_SHIPPED,
    SHIPPED,
    CANCELLED
}
