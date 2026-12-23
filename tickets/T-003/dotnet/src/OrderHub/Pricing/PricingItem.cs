using OrderHub.Common;

namespace OrderHub.Pricing;

/// <summary>One line to price: what, how many, at which unit price.</summary>
public sealed record PricingItem(string Sku, int Quantity, Money UnitPrice);
