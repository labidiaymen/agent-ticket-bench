using OrderHub.Common;

namespace OrderHub.Pricing;

public sealed record PricedLine(string Sku, int Quantity, Money UnitPrice, Money Gross, Money Discount, Money Net);

/// <summary>The result of pricing a set of lines for a region. All amounts in cents.</summary>
public sealed record PriceBreakdown(IReadOnlyList<PricedLine> Lines, Money Subtotal, int TaxRateBasisPoints, Money Tax, Money Total)
{
    public PricedLine Line(string sku) =>
        Lines.FirstOrDefault(line => line.Sku == sku)
        ?? throw new DomainException(ErrorCode.OrderLineNotFound, $"no priced line {sku}");
}
