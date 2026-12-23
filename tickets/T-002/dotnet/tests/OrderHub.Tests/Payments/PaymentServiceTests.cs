using OrderHub.Common;
using OrderHub.Events;
using OrderHub.Payments;

namespace OrderHub.Tests.Payments;

public class PaymentServiceTests
{
    private readonly FakePaymentGateway _gateway = new();
    private readonly EventRecorder _events;
    private readonly PaymentService _payments;

    public PaymentServiceTests()
    {
        var bus = new EventBus();
        _events = EventRecorder.AttachedTo(bus);
        _payments = new PaymentService(_gateway, bus);
    }

    [Fact]
    public void CapturesThroughTheGatewayAndEmitsAnEvent()
    {
        var payment = _payments.Capture("ORD-1", Money.OfCents(4050));
        Assert.Equal("PAY-0001", payment.PaymentId);
        Assert.Equal(Money.OfCents(4050), _gateway.CapturedAmount("PAY-0001"));
        Assert.Equal(new[] { new PaymentCaptured("ORD-1", "PAY-0001", Money.OfCents(4050)) }, _events.OfType<PaymentCaptured>());
    }

    [Fact]
    public void RefundsPartOfAPayment()
    {
        _payments.Capture("ORD-1", Money.OfCents(4050));
        var payment = _payments.Refund("ORD-1", Money.OfCents(1050));
        Assert.Equal(Money.OfCents(3000), payment.Net);
        Assert.Equal(new[] { new GatewayRefund("REF-0001", "PAY-0001", Money.OfCents(1050)) }, _gateway.Refunds);
        Assert.Equal(new[] { new PaymentRefunded("ORD-1", "PAY-0001", "REF-0001", Money.OfCents(1050)) },
            _events.OfType<PaymentRefunded>());
    }

    [Fact]
    public void RefusesToRefundMoreThanWasPaid()
    {
        _payments.Capture("ORD-1", Money.OfCents(1000));
        _payments.Refund("ORD-1", Money.OfCents(600));
        var error = Assert.Throws<DomainException>(() => _payments.Refund("ORD-1", Money.OfCents(401)));
        Assert.Equal(ErrorCode.RefundExceedsCaptured, error.Code);
    }

    [Fact]
    public void ADeclinedCaptureRecordsNothing()
    {
        _gateway.DeclineNextCapture();
        var error = Assert.Throws<DomainException>(() => _payments.Capture("ORD-1", Money.OfCents(1000)));
        Assert.Equal(ErrorCode.PaymentDeclined, error.Code);
        Assert.False(_payments.HasPayment("ORD-1"));
        Assert.Empty(_events.All);
    }

    [Fact]
    public void ADeclinedRefundRecordsNothing()
    {
        _payments.Capture("ORD-1", Money.OfCents(1000));
        _events.Clear();
        _gateway.DeclineNextRefund();
        var error = Assert.Throws<DomainException>(() => _payments.Refund("ORD-1", Money.OfCents(100)));
        Assert.Equal(ErrorCode.PaymentDeclined, error.Code);
        Assert.Equal(Money.OfCents(1000), _payments.PaymentFor("ORD-1").Net);
        Assert.Empty(_gateway.Refunds);
        Assert.Empty(_events.All);
    }

    [Fact]
    public void RefusesUnknownPayments()
    {
        var error = Assert.Throws<DomainException>(() => _payments.PaymentFor("ORD-9"));
        Assert.Equal(ErrorCode.PaymentNotFound, error.Code);
    }
}
