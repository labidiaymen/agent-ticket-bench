using OrderHub.Common;

namespace OrderHub.Pricing;

/// <summary>Sales tax rate per region, in basis points (2000 = 20%).</summary>
public sealed class TaxTable
{
    private readonly Dictionary<string, int> _ratesByRegion = new();

    public TaxTable WithRate(string region, int basisPoints)
    {
        _ratesByRegion[region] = basisPoints;
        return this;
    }

    public bool Knows(string region) => _ratesByRegion.ContainsKey(region);

    public int RateFor(string region) =>
        _ratesByRegion.TryGetValue(region, out int rate)
            ? rate
            : throw new DomainException(ErrorCode.UnknownTaxRegion, $"no tax rate for region {region}");
}
