package dev.orderhub.payments;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import dev.orderhub.common.IdGenerator;
import dev.orderhub.common.Money;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** An in-memory gateway for development and tests. It can be told to decline the next call. */
public final class FakePaymentGateway implements PaymentGateway {

    private final IdGenerator ids = new IdGenerator();
    private final Map<String, Money> capturedByPayment = new LinkedHashMap<>();
    private final List<GatewayRefund> refunds = new ArrayList<>();
    private boolean declineNextCapture;
    private boolean declineNextRefund;

    public void declineNextCapture() {
        declineNextCapture = true;
    }

    public void declineNextRefund() {
        declineNextRefund = true;
    }

    @Override
    public String capture(String reference, Money amount) {
        requirePositive(amount);
        if (declineNextCapture) {
            declineNextCapture = false;
            throw new DomainException(ErrorCode.PAYMENT_DECLINED, "capture for " + reference + " declined");
        }
        String paymentId = ids.next("PAY");
        capturedByPayment.put(paymentId, amount);
        return paymentId;
    }

    @Override
    public String refund(String paymentId, Money amount) {
        requirePositive(amount);
        Money captured = capturedByPayment.get(paymentId);
        if (captured == null) {
            throw new DomainException(ErrorCode.PAYMENT_NOT_FOUND, "no payment " + paymentId);
        }
        if (declineNextRefund) {
            declineNextRefund = false;
            throw new DomainException(ErrorCode.PAYMENT_DECLINED, "refund on " + paymentId + " declined");
        }
        Money refundable = captured.minus(refundedAmount(paymentId));
        if (amount.isGreaterThan(refundable)) {
            throw new DomainException(ErrorCode.REFUND_EXCEEDS_CAPTURED,
                    "refund of " + amount + " exceeds the " + refundable + " left on " + paymentId);
        }
        GatewayRefund refund = new GatewayRefund(ids.next("REF"), paymentId, amount);
        refunds.add(refund);
        return refund.refundId();
    }

    public Money capturedAmount(String paymentId) {
        return capturedByPayment.getOrDefault(paymentId, Money.ZERO);
    }

    public Money refundedAmount(String paymentId) {
        Money total = Money.ZERO;
        for (GatewayRefund refund : refunds) {
            if (refund.paymentId().equals(paymentId)) {
                total = total.plus(refund.amount());
            }
        }
        return total;
    }

    public List<GatewayRefund> refunds() {
        return List.copyOf(refunds);
    }

    private static void requirePositive(Money amount) {
        if (!amount.isPositive()) {
            throw new DomainException(ErrorCode.INVALID_AMOUNT, "amount must be positive, got " + amount);
        }
    }
}
