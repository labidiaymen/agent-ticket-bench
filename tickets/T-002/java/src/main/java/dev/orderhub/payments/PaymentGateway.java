package dev.orderhub.payments;

import dev.orderhub.common.Money;

/** The external payment provider. Implementations throw DomainException(PAYMENT_DECLINED) on refusal. */
public interface PaymentGateway {

    /** Captures the amount and returns the provider's payment id. */
    String capture(String reference, Money amount);

    /** Refunds part or all of a captured payment and returns the provider's refund id. */
    String refund(String paymentId, Money amount);
}
