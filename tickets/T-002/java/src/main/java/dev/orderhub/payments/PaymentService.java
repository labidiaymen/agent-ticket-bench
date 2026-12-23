package dev.orderhub.payments;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import dev.orderhub.common.Money;
import dev.orderhub.events.EventBus;
import java.util.HashMap;
import java.util.Map;

/** One payment per order, captured at confirmation and refunded in one or more steps. */
public final class PaymentService {

    private final PaymentGateway gateway;
    private final EventBus eventBus;
    private final Map<String, Payment> paymentsByOrder = new HashMap<>();

    public PaymentService(PaymentGateway gateway, EventBus eventBus) {
        this.gateway = gateway;
        this.eventBus = eventBus;
    }

    public Payment capture(String orderId, Money amount) {
        String paymentId = gateway.capture(orderId, amount);
        Payment payment = new Payment(orderId, paymentId, amount);
        paymentsByOrder.put(orderId, payment);
        eventBus.publish(new PaymentCaptured(orderId, paymentId, amount));
        return payment;
    }

    /** Refunds through the gateway. If the gateway refuses, nothing is recorded and no event is emitted. */
    public Payment refund(String orderId, Money amount) {
        Payment payment = paymentFor(orderId);
        if (amount.isGreaterThan(payment.net())) {
            throw new DomainException(ErrorCode.REFUND_EXCEEDS_CAPTURED,
                    "refund of " + amount + " exceeds the " + payment.net() + " paid for " + orderId);
        }
        String refundId = gateway.refund(payment.paymentId(), amount);
        payment.recordRefund(amount);
        eventBus.publish(new PaymentRefunded(orderId, payment.paymentId(), refundId, amount));
        return payment;
    }

    public boolean hasPayment(String orderId) {
        return paymentsByOrder.containsKey(orderId);
    }

    public Payment paymentFor(String orderId) {
        Payment payment = paymentsByOrder.get(orderId);
        if (payment == null) {
            throw new DomainException(ErrorCode.PAYMENT_NOT_FOUND, "no payment for order " + orderId);
        }
        return payment;
    }
}
