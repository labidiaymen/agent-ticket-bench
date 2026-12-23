package dev.orderhub.orders;

import dev.orderhub.common.Money;
import dev.orderhub.events.DomainEvent;

public record OrderCancelled(String orderId, Money refund) implements DomainEvent {
}
