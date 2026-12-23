using OrderHub.Common;

namespace OrderHub.Tests.Common;

public class MoneyTests
{
    [Fact]
    public void AddsSubtractsAndMultipliesInCents()
    {
        var price = Money.OfCents(1999);
        Assert.Equal(Money.OfCents(3998), price.Plus(price));
        Assert.Equal(Money.OfCents(1000), price.Minus(Money.OfCents(999)));
        Assert.Equal(Money.OfCents(5997), price.Times(3));
    }

    [Fact]
    public void ApplyRateRoundsToTheNearestCent()
    {
        Assert.Equal(Money.OfCents(900), Money.OfCents(5997).ApplyRate(1500));
        Assert.Equal(Money.OfCents(1), Money.OfCents(6).ApplyRate(1000));
        Assert.Equal(Money.OfCents(0), Money.OfCents(4).ApplyRate(1000));
    }

    [Fact]
    public void ApplyRateRoundsNegativeAmountsToTheNearestCent()
    {
        Assert.Equal(Money.OfCents(-1), Money.OfCents(-6).ApplyRate(1000));
        Assert.Equal(Money.OfCents(-900), Money.OfCents(-5997).ApplyRate(1500));
    }

    [Fact]
    public void ComparesByAmount()
    {
        Assert.True(Money.OfCents(2).IsGreaterThan(Money.OfCents(1)));
        Assert.True(Money.Zero.IsZero);
        Assert.Equal(Money.OfCents(42), Money.OfCents(42));
    }

    [Fact]
    public void FormatsAsUnitsAndCents()
    {
        Assert.Equal("12.50", Money.OfCents(1250).ToString());
        Assert.Equal("-0.05", Money.OfCents(-5).ToString());
    }
}
