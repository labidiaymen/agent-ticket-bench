package dev.orderhub.payments;

import dev.orderhub.common.Money;

public record GatewayRefund(String refundId, String paymentId, Money amount) {
}
