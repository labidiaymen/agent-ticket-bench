const BASIS_POINTS_PER_UNIT = 10_000;

/**
 * An amount of money in integer cents. The service works in a single currency.
 *
 * Rounding rule: whenever an amount is scaled by a rate, the result is rounded to the nearest
 * cent, with halves rounded away from zero (see applyRate).
 */
export class Money {
  /** @param {number} cents */
  constructor(cents) {
    if (!Number.isSafeInteger(cents)) {
      throw new TypeError(`Money needs a whole number of cents, got ${cents}`);
    }
    this.cents = cents;
    Object.freeze(this);
  }

  static ofCents(cents) {
    return new Money(cents);
  }

  plus(other) {
    return new Money(this.cents + other.cents);
  }

  minus(other) {
    return new Money(this.cents - other.cents);
  }

  times(quantity) {
    return new Money(this.cents * quantity);
  }

  /**
   * Scales this amount by a rate in basis points (1500 = 15%), rounding to the cent, halves away
   * from zero. This is the only rounding step in the service: discounts and tax both use it.
   */
  applyRate(basisPoints) {
    const scaled = this.cents * basisPoints;
    let whole = Math.trunc(scaled / BASIS_POINTS_PER_UNIT);
    const remainder = scaled % BASIS_POINTS_PER_UNIT;
    if (Math.abs(remainder) * 2 >= BASIS_POINTS_PER_UNIT) {
      whole += Math.sign(scaled);
    }
    return new Money(whole + 0);
  }

  get isZero() {
    return this.cents === 0;
  }

  get isPositive() {
    return this.cents > 0;
  }

  isGreaterThan(other) {
    return this.cents > other.cents;
  }

  equals(other) {
    return other instanceof Money && other.cents === this.cents;
  }

  toString() {
    const absolute = Math.abs(this.cents);
    const sign = this.cents < 0 ? '-' : '';
    return `${sign}${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, '0')}`;
  }
}

Money.ZERO = new Money(0);
