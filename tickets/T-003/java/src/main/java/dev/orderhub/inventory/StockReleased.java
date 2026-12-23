package dev.orderhub.inventory;

import dev.orderhub.events.DomainEvent;

public record StockReleased(String orderId, String sku, String warehouseId, int quantity) implements DomainEvent {
}
