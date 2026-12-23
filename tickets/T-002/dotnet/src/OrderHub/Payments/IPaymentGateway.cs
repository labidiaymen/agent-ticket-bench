using OrderHub.Common;

namespace OrderHub.Payments;

/// <summary>The external payment provider. Implementations throw DomainException(PaymentDeclined) on refusal.</summary>
public interface IPaymentGateway
{
    /// <summary>Captures the amount and returns the provider's payment id.</summary>
    string Capture(string reference, Money amount);

    /// <summary>Refunds part or all of a captured payment and returns the provider's refund id.</summary>
    string Refund(string paymentId, Money amount);
}
