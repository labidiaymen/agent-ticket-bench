package dev.orderhub.orders;

import dev.orderhub.common.Money;
import dev.orderhub.events.DomainEvent;

public record OrderConfirmed(String orderId, Money total) implements DomainEvent {
}
