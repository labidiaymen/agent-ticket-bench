package dev.orderhub.orders;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public final class OrderRepository {

    private final Map<String, Order> ordersById = new LinkedHashMap<>();

    public void save(Order order) {
        ordersById.put(order.id(), order);
    }

    public Optional<Order> findById(String orderId) {
        return Optional.ofNullable(ordersById.get(orderId));
    }

    public Order get(String orderId) {
        return findById(orderId)
                .orElseThrow(() -> new DomainException(ErrorCode.ORDER_NOT_FOUND, "no order " + orderId));
    }

    public List<Order> all() {
        return List.copyOf(ordersById.values());
    }
}
