using OrderHub.Common;

namespace OrderHub.Pricing;

/// <summary>A rule that may discount one order line. When several apply to a line, the largest discount wins.</summary>
public interface IPromotion
{
    string Description { get; }

    /// <summary>The discount for a line, or <see cref="Money.Zero"/> when the promotion does not apply.</summary>
    Money DiscountFor(string sku, int quantity, Money lineGross);
}
