package dev.orderhub.payments;

import dev.orderhub.common.Money;
import dev.orderhub.events.DomainEvent;

public record PaymentRefunded(String orderId, String paymentId, String refundId, Money amount) implements DomainEvent {
}
