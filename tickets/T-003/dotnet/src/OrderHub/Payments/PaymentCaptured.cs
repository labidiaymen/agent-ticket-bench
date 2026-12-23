using OrderHub.Common;
using OrderHub.Events;

namespace OrderHub.Payments;

public sealed record PaymentCaptured(string OrderId, string PaymentId, Money Amount) : IDomainEvent;
