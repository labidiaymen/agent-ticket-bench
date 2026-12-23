using OrderHub.Common;
using OrderHub.Orders;
using OrderHub.Pricing;

namespace OrderHub.Tests.Acceptance;

public class OrderAmountsAcceptanceTests
{
    private readonly AcceptanceShop _shop = new();

    private static PricingItem Item(string sku, int quantity, long unitCents) => new(sku, quantity, Money.OfCents(unitCents));

    private static long Rate(long amountCents, int basisPoints) => Money.OfCents(amountCents).ApplyRate(basisPoints).Cents;

    [Fact]
    public void A01_OneMugToDeHasVat238AndTotalAndCapture1488()
    {
        var order = _shop.Confirmed("DE", ("MUG", 1));
        Assert.Equal(1250, order.Pricing!.Subtotal.Cents);
        Assert.Equal(238, order.Pricing.Tax.Cents);
        Assert.Equal(1488, order.Total.Cents);
        Assert.Equal(1488, _shop.Captured(order));
        Assert.Equal(1488, _shop.Events.OfType<OrderConfirmed>()[0].Total.Cents);
    }

    [Fact]
    public void A02_SixMugsToDeHaveVat1283AndTotalAndCapture8033()
    {
        var order = _shop.Confirmed("DE", ("MUG", 6));
        Assert.Equal(750, order.Pricing!.Line("MUG").Discount.Cents);
        Assert.Equal(6750, order.Pricing.Subtotal.Cents);
        Assert.Equal(1283, order.Pricing.Tax.Cents);
        Assert.Equal(8033, order.Total.Cents);
        Assert.Equal(8033, _shop.Captured(order));
    }

    [Fact]
    public void A03_OneMugAndTwoCapsToDeStayAt3627()
    {
        var order = _shop.Confirmed("DE", ("MUG", 1), ("CAP", 2));
        Assert.Equal(3048, order.Pricing!.Subtotal.Cents);
        Assert.Equal(579, order.Pricing.Tax.Cents);
        Assert.Equal(3627, order.Total.Cents);
        Assert.Equal(3627, _shop.Captured(order));
    }

    [Fact]
    public void A04_TheQuoteShowsTheCorrectedFigures()
    {
        var one = _shop.Orders.Quote(_shop.Draft("DE", ("MUG", 1)).Id);
        Assert.Equal(238, one.Tax.Cents);
        Assert.Equal(1488, one.Total.Cents);
        var six = _shop.Orders.Quote(_shop.Draft("DE", ("MUG", 6)).Id);
        Assert.Equal(1283, six.Tax.Cents);
        Assert.Equal(8033, six.Total.Cents);
    }

    [Fact]
    public void A05_CancellingTheOrderRefundsTheCorrectedTotal()
    {
        var order = _shop.Confirmed("DE", ("MUG", 1));
        _shop.Events.Clear();
        _shop.Orders.Cancel(order.Id);
        var payment = _shop.Payments.PaymentFor(order.Id);
        Assert.Equal(1488, _shop.Gateway.RefundedAmount(payment.PaymentId).Cents);
        Assert.Equal(0, payment.Net.Cents);
        Assert.Equal(1488, _shop.Events.OfType<OrderCancelled>()[0].Refund.Cents);
    }

    [Fact]
    public void A06_ALineDiscountOfExactlyHalfACentRoundsUp()
    {
        var breakdown = _shop.Pricing.Price(new[] { Item("TEE", 10, 1999) }, "FR");
        Assert.Equal(19990, breakdown.Line("TEE").Gross.Cents);
        Assert.Equal(2999, breakdown.Line("TEE").Discount.Cents);
        Assert.Equal(16991, breakdown.Line("TEE").Net.Cents);
        Assert.Equal(3398, breakdown.Tax.Cents);
        Assert.Equal(20389, breakdown.Total.Cents);
    }

    [Fact]
    public void A07_TenTeesToFrAreCharged20389()
    {
        var order = _shop.Confirmed("FR", ("TEE", 10));
        Assert.Equal(2999, order.Pricing!.Line("TEE").Discount.Cents);
        Assert.Equal(20389, order.Total.Cents);
        Assert.Equal(20389, _shop.Captured(order));
    }

    [Fact]
    public void A08_AHalfCentDiscountAndAHalfCentTaxInOneOrder()
    {
        var breakdown = _shop.Pricing.Price(new[] { Item("TEE", 10, 1999), Item("PIN", 1, 59) }, "DE");
        Assert.Equal(2999, breakdown.Line("TEE").Discount.Cents);
        Assert.Equal(17050, breakdown.Subtotal.Cents);
        Assert.Equal(3240, breakdown.Tax.Cents);
        Assert.Equal(20290, breakdown.Total.Cents);
    }

    [Fact]
    public void A09_PromotionsRoundAHalfCentDiscountUp()
    {
        Assert.Equal(2999, new QuantityDiscountPromotion("TEE", 3, 1500).DiscountFor("TEE", 10, Money.OfCents(19990)).Cents);
        Assert.Equal(126, new QuantityDiscountPromotion("MUG", 1, 1000).DiscountFor("MUG", 1, Money.OfCents(1255)).Cents);
    }

    [Fact]
    public void A10_ApplyRateRoundsPositiveHalvesAwayFromZero()
    {
        Assert.Equal(1, Rate(5, 1000));
        Assert.Equal(2, Rate(15, 1000));
        Assert.Equal(238, Rate(1250, 1900));
        Assert.Equal(1283, Rate(6750, 1900));
        Assert.Equal(2999, Rate(19990, 1500));
    }

    [Fact]
    public void A11_ApplyRateRoundsNegativeHalvesAwayFromZero()
    {
        Assert.Equal(-1, Rate(-5, 1000));
        Assert.Equal(-238, Rate(-1250, 1900));
        Assert.Equal(-2999, Rate(-19990, 1500));
    }

    [Fact]
    public void A12_AmountsThatAreNotHalvesKeepTheirRounding()
    {
        Assert.Equal(0, Rate(4, 1000));
        Assert.Equal(1, Rate(6, 1000));
        Assert.Equal(900, Rate(5997, 1500));
        Assert.Equal(360, Rate(1798, 2000));
        Assert.Equal(579, Rate(3048, 1900));
        Assert.Equal(0, Rate(0, 1900));
        Assert.Equal(0, Rate(-4, 1000));
        Assert.Equal(-1, Rate(-6, 1000));
        Assert.Equal(-900, Rate(-5997, 1500));
    }
}
