package dev.orderhub.common;

/** Stable error codes carried by {@link DomainException}. Callers match on these, not on messages. */
public enum ErrorCode {
    PRODUCT_NOT_FOUND,
    DUPLICATE_PRODUCT,
    INVALID_PRICE,
    INVALID_QUANTITY,
    INVALID_AMOUNT,
    UNKNOWN_WAREHOUSE,
    INSUFFICIENT_STOCK,
    RESERVATION_NOT_FOUND,
    UNKNOWN_TAX_REGION,
    ORDER_NOT_FOUND,
    ORDER_LINE_NOT_FOUND,
    INVALID_ORDER_STATE,
    EMPTY_ORDER,
    SHIPMENT_EXCEEDS_REMAINING,
    PAYMENT_NOT_FOUND,
    PAYMENT_DECLINED,
    REFUND_EXCEEDS_CAPTURED
}
