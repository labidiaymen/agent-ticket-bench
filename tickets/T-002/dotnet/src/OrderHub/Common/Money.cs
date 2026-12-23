namespace OrderHub.Common;

/// <summary>
/// An amount of money in integer cents. The service works in a single currency.
/// Rounding rule: whenever an amount is scaled by a rate, the result is rounded to the
/// nearest cent, with halves rounded away from zero (see <see cref="ApplyRate"/>).
/// </summary>
public readonly record struct Money(long Cents) : IComparable<Money>
{
    private const long BasisPointsPerUnit = 10_000;

    public static readonly Money Zero = new(0);

    public static Money OfCents(long cents) => new(cents);

    public Money Plus(Money other) => new(checked(Cents + other.Cents));

    public Money Minus(Money other) => new(checked(Cents - other.Cents));

    public Money Times(int quantity) => new(checked(Cents * quantity));

    /// <summary>
    /// Scales this amount by a rate in basis points (1500 = 15%), rounding to the cent, halves
    /// away from zero. This is the only rounding step in the service: discounts and tax both use it.
    /// </summary>
    public Money ApplyRate(int basisPoints)
    {
        long scaled = checked(Cents * basisPoints);
        long whole = scaled / BasisPointsPerUnit;
        long remainder = scaled % BasisPointsPerUnit;
        if (Math.Abs(remainder) * 2 >= BasisPointsPerUnit)
        {
            whole += Math.Sign(scaled);
        }
        return new Money(whole);
    }

    public bool IsZero => Cents == 0;

    public bool IsPositive => Cents > 0;

    public bool IsGreaterThan(Money other) => Cents > other.Cents;

    public int CompareTo(Money other) => Cents.CompareTo(other.Cents);

    public override string ToString()
    {
        long absolute = Math.Abs(Cents);
        string sign = Cents < 0 ? "-" : "";
        return $"{sign}{absolute / 100}.{absolute % 100:D2}";
    }
}
