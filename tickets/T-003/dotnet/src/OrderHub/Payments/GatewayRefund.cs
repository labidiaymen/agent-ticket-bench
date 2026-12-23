using OrderHub.Common;

namespace OrderHub.Payments;

public sealed record GatewayRefund(string RefundId, string PaymentId, Money Amount);
