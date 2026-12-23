package dev.orderhub.events;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/** Keeps every published event in order. Used by tests and by the audit log. */
public final class EventRecorder implements Consumer<DomainEvent> {

    private final List<DomainEvent> recorded = new ArrayList<>();

    public static EventRecorder attachedTo(EventBus bus) {
        EventRecorder recorder = new EventRecorder();
        bus.subscribe(recorder);
        return recorder;
    }

    @Override
    public void accept(DomainEvent event) {
        recorded.add(event);
    }

    public List<DomainEvent> all() {
        return List.copyOf(recorded);
    }

    public <T extends DomainEvent> List<T> ofType(Class<T> eventType) {
        List<T> matching = new ArrayList<>();
        for (DomainEvent event : recorded) {
            if (eventType.isInstance(event)) {
                matching.add(eventType.cast(event));
            }
        }
        return matching;
    }

    public List<String> types() {
        return recorded.stream().map(DomainEvent::type).toList();
    }

    public void clear() {
        recorded.clear();
    }
}
