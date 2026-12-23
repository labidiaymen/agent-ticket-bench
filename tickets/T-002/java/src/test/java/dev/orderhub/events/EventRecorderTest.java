package dev.orderhub.events;

import static org.junit.jupiter.api.Assertions.assertEquals;

import dev.orderhub.orders.OrderShipped;
import dev.orderhub.inventory.StockReserved;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class EventRecorderTest {

    @Test
    void recordsEventsInPublicationOrder() {
        EventBus bus = new EventBus();
        EventRecorder recorder = EventRecorder.attachedTo(bus);
        bus.publish(new StockReserved("ORD-1", "MUG", "WH-NORTH", 1));
        bus.publish(new OrderShipped("ORD-1"));
        assertEquals(List.of("StockReserved", "OrderShipped"), recorder.types());
    }

    @Test
    void filtersByType() {
        EventBus bus = new EventBus();
        EventRecorder recorder = EventRecorder.attachedTo(bus);
        bus.publish(new StockReserved("ORD-1", "MUG", "WH-NORTH", 1));
        bus.publish(new OrderShipped("ORD-1"));
        assertEquals(List.of(new OrderShipped("ORD-1")), recorder.ofType(OrderShipped.class));
    }

    @Test
    void deliversToEverySubscriber() {
        EventBus bus = new EventBus();
        List<String> first = new ArrayList<>();
        List<String> second = new ArrayList<>();
        bus.subscribe(event -> first.add(event.orderId()));
        bus.subscribe(event -> second.add(event.orderId()));
        bus.publish(new OrderShipped("ORD-7"));
        assertEquals(List.of("ORD-7"), first);
        assertEquals(List.of("ORD-7"), second);
    }
}
