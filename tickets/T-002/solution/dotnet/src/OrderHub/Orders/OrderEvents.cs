using OrderHub.Common;
using OrderHub.Events;

namespace OrderHub.Orders;

public sealed record OrderCreated(string OrderId, string CustomerId, string Region) : IDomainEvent;

public sealed record OrderConfirmed(string OrderId, Money Total) : IDomainEvent;

public sealed record OrderLineShipped(string OrderId, string Sku, int Quantity) : IDomainEvent;

public sealed record OrderShipped(string OrderId) : IDomainEvent;

public sealed record OrderCancelled(string OrderId, Money Refund) : IDomainEvent;

public sealed record OrderLinesCancelled(string OrderId, IReadOnlyList<LineCancellation> Lines, Money Refund, Money NewTotal)
    : IDomainEvent;
