namespace OrderHub.Events;

/// <summary>
/// Something that happened in the domain. Events are immutable records owned by the module
/// that emits them (orders, inventory, payments).
/// </summary>
public interface IDomainEvent
{
    string OrderId { get; }

    string Type => GetType().Name;
}
