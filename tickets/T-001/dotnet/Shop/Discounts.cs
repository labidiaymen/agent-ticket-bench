namespace Shop;

/// <summary>Applies discount codes to an order total. All amounts are integer cents.</summary>
public static class Discounts
{
    private static readonly Dictionary<string, int> Percent = new()
    {
        ["SAVE10"] = 10,
        ["SAVE15"] = 15,
        ["SAVE20"] = 20,
    };

    private static readonly Dictionary<string, long> Fixed = new()
    {
        ["FLAT500"] = 500,
        ["FLAT1000"] = 1000,
    };

    /// <summary>Returns the amount to pay in cents after applying the codes.</summary>
    public static long ApplyDiscount(long totalCents, IReadOnlyList<string> codes)
    {
        long total = totalCents;
        foreach (var code in codes)
        {
            if (Percent.TryGetValue(code, out var pct))
            {
                total -= (total * pct + 50) / 100;
            }
            else if (Fixed.TryGetValue(code, out var amount))
            {
                total -= amount;
            }
            total = Math.Max(0, total);
        }
        return total;
    }
}
