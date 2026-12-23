import { DomainError } from '../common/domain-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { Money } from '../common/money.js';

/** The result of pricing a set of lines for a region. All amounts are Money. */
export class PriceBreakdown {
  constructor({ lines, subtotal, taxRateBasisPoints, tax, total }) {
    this.lines = Object.freeze([...lines]);
    this.subtotal = subtotal;
    this.taxRateBasisPoints = taxRateBasisPoints;
    this.tax = tax;
    this.total = total;
    Object.freeze(this);
  }

  line(sku) {
    const found = this.lines.find((line) => line.sku === sku);
    if (!found) {
      throw new DomainError(ErrorCode.ORDER_LINE_NOT_FOUND, `no priced line ${sku}`);
    }
    return found;
  }
}

/**
 * Prices lines for a region. Items are { sku, quantity, unitPrice }.
 *
 * Per line: gross = unit price x quantity; discount = the best applicable promotion, rounded to
 * the cent by Money.applyRate; net = gross - discount. Lines with a quantity of zero are left
 * out. Tax is computed once, on the sum of the line nets, with the same rounding.
 * total = subtotal + tax.
 */
export class PricingService {
  #taxTable;
  #promotions = [];

  constructor(taxTable) {
    this.#taxTable = taxTable;
  }

  addPromotion(promotion) {
    this.#promotions.push(promotion);
  }

  promotions() {
    return [...this.#promotions];
  }

  ensureRegion(region) {
    this.#taxTable.rateFor(region);
  }

  price(items, region) {
    const taxRateBasisPoints = this.#taxTable.rateFor(region);
    const lines = [];
    let subtotal = Money.ZERO;
    for (const { sku, quantity, unitPrice } of items) {
      if (quantity === 0) {
        continue;
      }
      const gross = unitPrice.times(quantity);
      const discount = this.#bestDiscount(sku, quantity, gross);
      const net = gross.minus(discount);
      lines.push(Object.freeze({ sku, quantity, unitPrice, gross, discount, net }));
      subtotal = subtotal.plus(net);
    }
    const tax = subtotal.applyRate(taxRateBasisPoints);
    return new PriceBreakdown({ lines, subtotal, taxRateBasisPoints, tax, total: subtotal.plus(tax) });
  }

  #bestDiscount(sku, quantity, gross) {
    let best = Money.ZERO;
    for (const promotion of this.#promotions) {
      const candidate = promotion.discountFor(sku, quantity, gross);
      if (candidate.isGreaterThan(best)) {
        best = candidate;
      }
    }
    return best;
  }
}
