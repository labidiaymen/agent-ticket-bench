namespace OrderHub.Events;

/// <summary>Keeps every published event in order. Used by tests and by the audit log.</summary>
public sealed class EventRecorder
{
    private readonly List<IDomainEvent> _recorded = new();

    public static EventRecorder AttachedTo(EventBus bus)
    {
        var recorder = new EventRecorder();
        bus.Subscribe(recorder.Record);
        return recorder;
    }

    public void Record(IDomainEvent domainEvent) => _recorded.Add(domainEvent);

    public IReadOnlyList<IDomainEvent> All => _recorded.ToList();

    public IReadOnlyList<T> OfType<T>() where T : IDomainEvent => _recorded.OfType<T>().ToList();

    public IReadOnlyList<string> Types => _recorded.Select(recorded => recorded.Type).ToList();

    public void Clear() => _recorded.Clear();
}
