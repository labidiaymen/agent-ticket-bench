namespace Shop.Tests;

public class HiddenDiscountsTests
{
    [Fact]
    public void Example1TwoPercentCodes() =>
        Assert.Equal(7000, Discounts.ApplyDiscount(10000, new[] { "SAVE10", "SAVE20" }));

    [Fact]
    public void Example2FixedAndPercent() =>
        Assert.Equal(4000, Discounts.ApplyDiscount(5000, new[] { "FLAT500", "SAVE10" }));

    [Fact]
    public void Example3RoundingWithStack() =>
        Assert.Equal(703, Discounts.ApplyDiscount(1005, new[] { "SAVE10", "SAVE20" }));

    [Fact]
    public void ThreePercentCodes() =>
        Assert.Equal(1100, Discounts.ApplyDiscount(2000, new[] { "SAVE10", "SAVE15", "SAVE20" }));

    [Fact]
    public void StackedCodesNeverBelowZero() =>
        Assert.Equal(0, Discounts.ApplyDiscount(1000, new[] { "SAVE20", "FLAT1000" }));

    [Fact]
    public void OrderOfCodesDoesNotMatter()
    {
        Assert.Equal(7000, Discounts.ApplyDiscount(10000, new[] { "SAVE20", "SAVE10" }));
        Assert.Equal(4000, Discounts.ApplyDiscount(5000, new[] { "SAVE10", "FLAT500" }));
    }

    [Fact]
    public void EachPercentAmountRoundsHalfUp() =>
        Assert.Equal(749, Discounts.ApplyDiscount(999, new[] { "SAVE15", "SAVE10" }));

    [Fact]
    public void UnknownCodesAreIgnoredInAStack() =>
        Assert.Equal(7000, Discounts.ApplyDiscount(10000, new[] { "BOGUS", "SAVE10", "SAVE20" }));
}
