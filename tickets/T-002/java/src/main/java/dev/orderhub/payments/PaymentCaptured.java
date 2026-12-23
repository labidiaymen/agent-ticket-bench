package dev.orderhub.payments;

import dev.orderhub.common.Money;
import dev.orderhub.events.DomainEvent;

public record PaymentCaptured(String orderId, String paymentId, Money amount) implements DomainEvent {
}
