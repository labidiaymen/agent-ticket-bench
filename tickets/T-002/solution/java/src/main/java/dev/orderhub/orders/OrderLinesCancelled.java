package dev.orderhub.orders;

import dev.orderhub.common.Money;
import dev.orderhub.events.DomainEvent;
import java.util.List;

public record OrderLinesCancelled(String orderId, List<LineCancellation> lines, Money refund, Money newTotal)
        implements DomainEvent {

    public OrderLinesCancelled {
        lines = List.copyOf(lines);
    }
}
