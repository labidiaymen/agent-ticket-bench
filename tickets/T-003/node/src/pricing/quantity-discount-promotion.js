import { Money } from '../common/money.js';

/**
 * "Buy 3, get 10% off the line": a percentage off the whole line once its quantity reaches a
 * threshold. Promotions expose description and discountFor(sku, quantity, lineGross).
 */
export class QuantityDiscountPromotion {
  constructor(sku, minimumQuantity, discountBasisPoints) {
    this.sku = sku;
    this.minimumQuantity = minimumQuantity;
    this.discountBasisPoints = discountBasisPoints;
    Object.freeze(this);
  }

  get description() {
    return `Buy ${this.minimumQuantity} ${this.sku}, get ${this.discountBasisPoints / 100}% off the line`;
  }

  /** The discount for a line, or Money.ZERO when the promotion does not apply. */
  discountFor(sku, quantity, lineGross) {
    if (sku !== this.sku || quantity < this.minimumQuantity) {
      return Money.ZERO;
    }
    return lineGross.applyRate(this.discountBasisPoints);
  }
}
