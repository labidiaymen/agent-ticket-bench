using OrderHub.Common;
using OrderHub.Events;

namespace OrderHub.Payments;

/// <summary>One payment per order, captured at confirmation and refunded in one or more steps.</summary>
public sealed class PaymentService
{
    private readonly IPaymentGateway _gateway;
    private readonly EventBus _eventBus;
    private readonly Dictionary<string, Payment> _paymentsByOrder = new();

    public PaymentService(IPaymentGateway gateway, EventBus eventBus)
    {
        _gateway = gateway;
        _eventBus = eventBus;
    }

    public Payment Capture(string orderId, Money amount)
    {
        string paymentId = _gateway.Capture(orderId, amount);
        var payment = new Payment(orderId, paymentId, amount);
        _paymentsByOrder[orderId] = payment;
        _eventBus.Publish(new PaymentCaptured(orderId, paymentId, amount));
        return payment;
    }

    /// <summary>Refunds through the gateway. If the gateway refuses, nothing is recorded and no event is emitted.</summary>
    public Payment Refund(string orderId, Money amount)
    {
        var payment = PaymentFor(orderId);
        if (amount.IsGreaterThan(payment.Net))
        {
            throw new DomainException(ErrorCode.RefundExceedsCaptured,
                $"refund of {amount} exceeds the {payment.Net} paid for {orderId}");
        }
        string refundId = _gateway.Refund(payment.PaymentId, amount);
        payment.RecordRefund(amount);
        _eventBus.Publish(new PaymentRefunded(orderId, payment.PaymentId, refundId, amount));
        return payment;
    }

    public bool HasPayment(string orderId) => _paymentsByOrder.ContainsKey(orderId);

    public Payment PaymentFor(string orderId) =>
        _paymentsByOrder.TryGetValue(orderId, out var payment)
            ? payment
            : throw new DomainException(ErrorCode.PaymentNotFound, $"no payment for order {orderId}");
}
