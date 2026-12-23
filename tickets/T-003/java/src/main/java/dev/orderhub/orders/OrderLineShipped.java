package dev.orderhub.orders;

import dev.orderhub.events.DomainEvent;

public record OrderLineShipped(String orderId, String sku, int quantity) implements DomainEvent {
}
