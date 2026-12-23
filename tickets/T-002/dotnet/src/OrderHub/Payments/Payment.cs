using OrderHub.Common;

namespace OrderHub.Payments;

/// <summary>What the service knows about the payment of one order.</summary>
public sealed class Payment
{
    internal Payment(string orderId, string paymentId, Money captured)
    {
        OrderId = orderId;
        PaymentId = paymentId;
        Captured = captured;
    }

    public string OrderId { get; }

    public string PaymentId { get; }

    public Money Captured { get; }

    public Money Refunded { get; private set; } = Money.Zero;

    /// <summary>Captured minus refunded: what the customer has paid and not got back.</summary>
    public Money Net => Captured.Minus(Refunded);

    internal void RecordRefund(Money amount) => Refunded = Refunded.Plus(amount);
}
