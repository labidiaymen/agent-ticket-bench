namespace OrderHub.Events;

/// <summary>Synchronous, in-process publish and subscribe. Subscribers are called in subscription order.</summary>
public sealed class EventBus
{
    private readonly List<Action<IDomainEvent>> _subscribers = new();

    public void Subscribe(Action<IDomainEvent> subscriber) => _subscribers.Add(subscriber);

    public void Publish(IDomainEvent domainEvent)
    {
        foreach (var subscriber in _subscribers.ToList())
        {
            subscriber(domainEvent);
        }
    }
}
