using OrderHub.Common;
using OrderHub.Pricing;

namespace OrderHub.Tests.Pricing;

public class PricingServiceTests
{
    private readonly PricingService _pricing;

    public PricingServiceTests()
    {
        _pricing = new PricingService(new TaxTable().WithRate("FR", 2000).WithRate("DE", 1900));
        _pricing.AddPromotion(new QuantityDiscountPromotion("MUG", 3, 1000));
        _pricing.AddPromotion(new QuantityDiscountPromotion("TEE", 3, 1500));
    }

    private static PricingItem Item(string sku, int quantity, long unitCents) => new(sku, quantity, Money.OfCents(unitCents));

    [Fact]
    public void PricesLinesWithoutPromotionAndAddsTax()
    {
        var breakdown = _pricing.Price(new[] { Item("CAP", 2, 899) }, "FR");
        Assert.Equal(Money.OfCents(1798), breakdown.Subtotal);
        Assert.Equal(Money.OfCents(360), breakdown.Tax);
        Assert.Equal(Money.OfCents(2158), breakdown.Total);
    }

    [Fact]
    public void AppliesQuantityDiscountFromTheThreshold()
    {
        var breakdown = _pricing.Price(new[] { Item("MUG", 3, 1250) }, "FR");
        Assert.Equal(Money.OfCents(375), breakdown.Line("MUG").Discount);
        Assert.Equal(Money.OfCents(3375), breakdown.Line("MUG").Net);
        Assert.Equal(Money.OfCents(4050), breakdown.Total);
    }

    [Fact]
    public void NoDiscountBelowTheThreshold()
    {
        var breakdown = _pricing.Price(new[] { Item("MUG", 2, 1250) }, "FR");
        Assert.Equal(Money.Zero, breakdown.Line("MUG").Discount);
        Assert.Equal(Money.OfCents(3000), breakdown.Total);
    }

    [Fact]
    public void RoundsDiscountPerLineAndTaxOncePerOrder()
    {
        var breakdown = _pricing.Price(new[] { Item("TEE", 3, 1999), Item("CAP", 1, 899) }, "DE");
        Assert.Equal(Money.OfCents(900), breakdown.Line("TEE").Discount);
        Assert.Equal(Money.OfCents(5996), breakdown.Subtotal);
        Assert.Equal(Money.OfCents(1139), breakdown.Tax);
        Assert.Equal(Money.OfCents(7135), breakdown.Total);
    }

    [Fact]
    public void TheLargestApplicableDiscountWins()
    {
        _pricing.AddPromotion(new QuantityDiscountPromotion("MUG", 2, 500));
        _pricing.AddPromotion(new QuantityDiscountPromotion("MUG", 4, 2000));
        Assert.Equal(Money.OfCents(125), _pricing.Price(new[] { Item("MUG", 2, 1250) }, "FR").Line("MUG").Discount);
        Assert.Equal(Money.OfCents(1000), _pricing.Price(new[] { Item("MUG", 4, 1250) }, "FR").Line("MUG").Discount);
    }

    [Fact]
    public void LeavesOutLinesWithNoQuantityAndPricesNothingAsZero()
    {
        var breakdown = _pricing.Price(new[] { Item("MUG", 0, 1250) }, "FR");
        Assert.Empty(breakdown.Lines);
        Assert.Equal(Money.Zero, breakdown.Total);
    }

    [Fact]
    public void RefusesUnknownRegions()
    {
        var error = Assert.Throws<DomainException>(() => _pricing.Price(new[] { Item("CAP", 1, 899) }, "XX"));
        Assert.Equal(ErrorCode.UnknownTaxRegion, error.Code);
    }
}
