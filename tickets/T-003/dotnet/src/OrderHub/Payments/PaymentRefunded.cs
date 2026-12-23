using OrderHub.Common;
using OrderHub.Events;

namespace OrderHub.Payments;

public sealed record PaymentRefunded(string OrderId, string PaymentId, string RefundId, Money Amount) : IDomainEvent;
