using OrderHub.Common;

namespace OrderHub.Pricing;

/// <summary>"Buy 3, get 10% off the line": a percentage off the whole line once its quantity reaches a threshold.</summary>
public sealed record QuantityDiscountPromotion(string Sku, int MinimumQuantity, int DiscountBasisPoints) : IPromotion
{
    public string Description => $"Buy {MinimumQuantity} {Sku}, get {DiscountBasisPoints / 100.0}% off the line";

    public Money DiscountFor(string sku, int quantity, Money lineGross) =>
        sku == Sku && quantity >= MinimumQuantity ? lineGross.ApplyRate(DiscountBasisPoints) : Money.Zero;
}
