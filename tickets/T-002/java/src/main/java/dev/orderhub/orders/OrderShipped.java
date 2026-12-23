package dev.orderhub.orders;

import dev.orderhub.events.DomainEvent;

public record OrderShipped(String orderId) implements DomainEvent {
}
