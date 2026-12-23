package dev.orderhub.common;

/**
 * An amount of money in integer cents. The service works in a single currency.
 *
 * <p>Rounding rule: whenever an amount is scaled by a rate, the result is rounded to the
 * nearest cent, with halves rounded away from zero (see {@link #applyRate(int)}).
 */
public record Money(long cents) implements Comparable<Money> {

    public static final Money ZERO = new Money(0);

    private static final long BASIS_POINTS_PER_UNIT = 10_000;

    public static Money ofCents(long cents) {
        return new Money(cents);
    }

    public Money plus(Money other) {
        return new Money(Math.addExact(cents, other.cents));
    }

    public Money minus(Money other) {
        return new Money(Math.subtractExact(cents, other.cents));
    }

    public Money times(int quantity) {
        return new Money(Math.multiplyExact(cents, quantity));
    }

    /**
     * Scales this amount by a rate expressed in basis points (1500 = 15%), rounding the
     * result to the cent, halves away from zero. This is the only rounding step in the
     * service: discounts and tax both go through it.
     */
    public Money applyRate(int basisPoints) {
        long scaled = Math.multiplyExact(cents, (long) basisPoints);
        long whole = scaled / BASIS_POINTS_PER_UNIT;
        long remainder = scaled % BASIS_POINTS_PER_UNIT;
        if (Math.abs(remainder) * 2 >= BASIS_POINTS_PER_UNIT) {
            whole += Long.signum(scaled);
        }
        return new Money(whole);
    }

    public boolean isZero() {
        return cents == 0;
    }

    public boolean isPositive() {
        return cents > 0;
    }

    public boolean isGreaterThan(Money other) {
        return cents > other.cents;
    }

    @Override
    public int compareTo(Money other) {
        return Long.compare(cents, other.cents);
    }

    @Override
    public String toString() {
        long absolute = Math.abs(cents);
        String sign = cents < 0 ? "-" : "";
        return String.format("%s%d.%02d", sign, absolute / 100, absolute % 100);
    }
}
