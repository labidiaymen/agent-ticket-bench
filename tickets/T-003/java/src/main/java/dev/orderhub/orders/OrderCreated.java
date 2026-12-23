package dev.orderhub.orders;

import dev.orderhub.events.DomainEvent;

public record OrderCreated(String orderId, String customerId, String region) implements DomainEvent {
}
