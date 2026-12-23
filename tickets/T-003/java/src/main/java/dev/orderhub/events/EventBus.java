package dev.orderhub.events;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/** Synchronous, in-process publish and subscribe. Subscribers are called in subscription order. */
public final class EventBus {

    private final List<Consumer<DomainEvent>> subscribers = new ArrayList<>();

    public void subscribe(Consumer<DomainEvent> subscriber) {
        subscribers.add(subscriber);
    }

    public void publish(DomainEvent event) {
        for (Consumer<DomainEvent> subscriber : List.copyOf(subscribers)) {
            subscriber.accept(event);
        }
    }
}
