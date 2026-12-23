namespace Shop.Tests;

public class DiscountsTests
{
    [Fact]
    public void NoCodesKeepsTotal() =>
        Assert.Equal(10000, Discounts.ApplyDiscount(10000, Array.Empty<string>()));

    [Fact]
    public void SinglePercentCode() =>
        Assert.Equal(9000, Discounts.ApplyDiscount(10000, new[] { "SAVE10" }));

    [Fact]
    public void SingleFixedCode() =>
        Assert.Equal(1500, Discounts.ApplyDiscount(2000, new[] { "FLAT500" }));

    [Fact]
    public void FixedCodeNeverGoesBelowZero() =>
        Assert.Equal(0, Discounts.ApplyDiscount(300, new[] { "FLAT1000" }));

    [Fact]
    public void UnknownCodeIsIgnored() =>
        Assert.Equal(10000, Discounts.ApplyDiscount(10000, new[] { "NOPE" }));

    [Fact]
    public void PercentRoundsHalfUp() =>
        Assert.Equal(849, Discounts.ApplyDiscount(999, new[] { "SAVE15" }));
}
