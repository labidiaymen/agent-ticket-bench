package dev.orderhub.payments;

import dev.orderhub.common.Money;

/** What the service knows about the payment of one order. */
public final class Payment {

    private final String orderId;
    private final String paymentId;
    private final Money captured;
    private Money refunded = Money.ZERO;

    Payment(String orderId, String paymentId, Money captured) {
        this.orderId = orderId;
        this.paymentId = paymentId;
        this.captured = captured;
    }

    public String orderId() {
        return orderId;
    }

    public String paymentId() {
        return paymentId;
    }

    public Money captured() {
        return captured;
    }

    public Money refunded() {
        return refunded;
    }

    /** Captured minus refunded: what the customer has paid and not got back. */
    public Money net() {
        return captured.minus(refunded);
    }

    void recordRefund(Money amount) {
        refunded = refunded.plus(amount);
    }
}
