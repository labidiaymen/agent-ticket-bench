using OrderHub.Common;

namespace OrderHub.Payments;

/// <summary>An in-memory gateway for development and tests. It can be told to decline the next call.</summary>
public sealed class FakePaymentGateway : IPaymentGateway
{
    private readonly IdGenerator _ids = new();
    private readonly Dictionary<string, Money> _capturedByPayment = new();
    private readonly List<GatewayRefund> _refunds = new();
    private bool _declineNextCapture;
    private bool _declineNextRefund;

    public void DeclineNextCapture() => _declineNextCapture = true;

    public void DeclineNextRefund() => _declineNextRefund = true;

    public string Capture(string reference, Money amount)
    {
        RequirePositive(amount);
        if (_declineNextCapture)
        {
            _declineNextCapture = false;
            throw new DomainException(ErrorCode.PaymentDeclined, $"capture for {reference} declined");
        }
        string paymentId = _ids.Next("PAY");
        _capturedByPayment[paymentId] = amount;
        return paymentId;
    }

    public string Refund(string paymentId, Money amount)
    {
        RequirePositive(amount);
        if (!_capturedByPayment.TryGetValue(paymentId, out var captured))
        {
            throw new DomainException(ErrorCode.PaymentNotFound, $"no payment {paymentId}");
        }
        if (_declineNextRefund)
        {
            _declineNextRefund = false;
            throw new DomainException(ErrorCode.PaymentDeclined, $"refund on {paymentId} declined");
        }
        var refundable = captured.Minus(RefundedAmount(paymentId));
        if (amount.IsGreaterThan(refundable))
        {
            throw new DomainException(ErrorCode.RefundExceedsCaptured,
                $"refund of {amount} exceeds the {refundable} left on {paymentId}");
        }
        var refund = new GatewayRefund(_ids.Next("REF"), paymentId, amount);
        _refunds.Add(refund);
        return refund.RefundId;
    }

    public Money CapturedAmount(string paymentId) =>
        _capturedByPayment.TryGetValue(paymentId, out var captured) ? captured : Money.Zero;

    public Money RefundedAmount(string paymentId) =>
        _refunds.Where(refund => refund.PaymentId == paymentId)
            .Aggregate(Money.Zero, (total, refund) => total.Plus(refund.Amount));

    public IReadOnlyList<GatewayRefund> Refunds => _refunds.ToList();

    private static void RequirePositive(Money amount)
    {
        if (!amount.IsPositive)
        {
            throw new DomainException(ErrorCode.InvalidAmount, $"amount must be positive, got {amount}");
        }
    }
}
