import { DomainError } from '../common/domain-error.js';
import { ErrorCode } from '../common/error-codes.js';

/** Sales tax rate per region, in basis points (2000 = 20%). */
export class TaxTable {
  #ratesByRegion = new Map();

  withRate(region, basisPoints) {
    this.#ratesByRegion.set(region, basisPoints);
    return this;
  }

  knows(region) {
    return this.#ratesByRegion.has(region);
  }

  rateFor(region) {
    if (!this.#ratesByRegion.has(region)) {
      throw new DomainError(ErrorCode.UNKNOWN_TAX_REGION, `no tax rate for region ${region}`);
    }
    return this.#ratesByRegion.get(region);
  }
}
