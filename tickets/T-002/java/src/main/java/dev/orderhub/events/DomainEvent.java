package dev.orderhub.events;

/**
 * Something that happened in the domain. Events are immutable records owned by the module
 * that emits them (orders, inventory, payments).
 */
public interface DomainEvent {

    String orderId();

    default String type() {
        return getClass().getSimpleName();
    }
}
