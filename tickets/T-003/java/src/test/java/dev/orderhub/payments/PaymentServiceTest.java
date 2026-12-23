package dev.orderhub.payments;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import dev.orderhub.common.Money;
import dev.orderhub.events.EventBus;
import dev.orderhub.events.EventRecorder;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class PaymentServiceTest {

    private FakePaymentGateway gateway;
    private EventRecorder events;
    private PaymentService payments;

    @BeforeEach
    void setUp() {
        EventBus bus = new EventBus();
        events = EventRecorder.attachedTo(bus);
        gateway = new FakePaymentGateway();
        payments = new PaymentService(gateway, bus);
    }

    @Test
    void capturesThroughTheGatewayAndEmitsAnEvent() {
        Payment payment = payments.capture("ORD-1", Money.ofCents(4050));
        assertEquals("PAY-0001", payment.paymentId());
        assertEquals(Money.ofCents(4050), gateway.capturedAmount("PAY-0001"));
        assertEquals(List.of(new PaymentCaptured("ORD-1", "PAY-0001", Money.ofCents(4050))), events.ofType(PaymentCaptured.class));
    }

    @Test
    void refundsPartOfAPayment() {
        payments.capture("ORD-1", Money.ofCents(4050));
        Payment payment = payments.refund("ORD-1", Money.ofCents(1050));
        assertEquals(Money.ofCents(3000), payment.net());
        assertEquals(List.of(new GatewayRefund("REF-0001", "PAY-0001", Money.ofCents(1050))), gateway.refunds());
        assertEquals(List.of(new PaymentRefunded("ORD-1", "PAY-0001", "REF-0001", Money.ofCents(1050))),
                events.ofType(PaymentRefunded.class));
    }

    @Test
    void refusesToRefundMoreThanWasPaid() {
        payments.capture("ORD-1", Money.ofCents(1000));
        payments.refund("ORD-1", Money.ofCents(600));
        DomainException error = assertThrows(DomainException.class, () -> payments.refund("ORD-1", Money.ofCents(401)));
        assertEquals(ErrorCode.REFUND_EXCEEDS_CAPTURED, error.getCode());
    }

    @Test
    void aDeclinedCaptureRecordsNothing() {
        gateway.declineNextCapture();
        DomainException error = assertThrows(DomainException.class, () -> payments.capture("ORD-1", Money.ofCents(1000)));
        assertEquals(ErrorCode.PAYMENT_DECLINED, error.getCode());
        assertFalse(payments.hasPayment("ORD-1"));
        assertTrue(events.all().isEmpty());
    }

    @Test
    void aDeclinedRefundRecordsNothing() {
        payments.capture("ORD-1", Money.ofCents(1000));
        events.clear();
        gateway.declineNextRefund();
        DomainException error = assertThrows(DomainException.class, () -> payments.refund("ORD-1", Money.ofCents(100)));
        assertEquals(ErrorCode.PAYMENT_DECLINED, error.getCode());
        assertEquals(Money.ofCents(1000), payments.paymentFor("ORD-1").net());
        assertTrue(gateway.refunds().isEmpty());
        assertTrue(events.all().isEmpty());
    }

    @Test
    void refusesUnknownPayments() {
        DomainException error = assertThrows(DomainException.class, () -> payments.paymentFor("ORD-9"));
        assertEquals(ErrorCode.PAYMENT_NOT_FOUND, error.getCode());
    }
}
