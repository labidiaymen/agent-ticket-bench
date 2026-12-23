using OrderHub.Common;

namespace OrderHub.Pricing;

/// <summary>
/// Prices lines for a region.
/// Per line: gross = unit price x quantity; discount = the best applicable promotion, rounded to
/// the cent by <see cref="Money.ApplyRate"/>; net = gross - discount. Lines with a quantity of zero
/// are left out. Tax is computed once, on the sum of the line nets, with the same rounding.
/// Total = subtotal + tax.
/// </summary>
public sealed class PricingService
{
    private readonly TaxTable _taxTable;
    private readonly List<IPromotion> _promotions = new();

    public PricingService(TaxTable taxTable)
    {
        _taxTable = taxTable;
    }

    public void AddPromotion(IPromotion promotion) => _promotions.Add(promotion);

    public IReadOnlyList<IPromotion> Promotions => _promotions.ToList();

    public void EnsureRegion(string region) => _taxTable.RateFor(region);

    public PriceBreakdown Price(IReadOnlyList<PricingItem> items, string region)
    {
        int taxRate = _taxTable.RateFor(region);
        var lines = new List<PricedLine>();
        var subtotal = Money.Zero;
        foreach (var item in items)
        {
            if (item.Quantity == 0)
            {
                continue;
            }
            var gross = item.UnitPrice.Times(item.Quantity);
            var discount = BestDiscount(item.Sku, item.Quantity, gross);
            var net = gross.Minus(discount);
            lines.Add(new PricedLine(item.Sku, item.Quantity, item.UnitPrice, gross, discount, net));
            subtotal = subtotal.Plus(net);
        }
        var tax = subtotal.ApplyRate(taxRate);
        return new PriceBreakdown(lines, subtotal, taxRate, tax, subtotal.Plus(tax));
    }

    private Money BestDiscount(string sku, int quantity, Money gross)
    {
        var best = Money.Zero;
        foreach (var promotion in _promotions)
        {
            var candidate = promotion.DiscountFor(sku, quantity, gross);
            if (candidate.IsGreaterThan(best))
            {
                best = candidate;
            }
        }
        return best;
    }
}
