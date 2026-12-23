import { DomainError } from '../common/domain-error.js';
import { ErrorCode } from '../common/error-codes.js';

function product(sku, name, unitPrice) {
  return Object.freeze({ sku, name, unitPrice });
}

/** In-memory product repository keyed by SKU. Products are frozen { sku, name, unitPrice }. */
export class ProductCatalog {
  #productsBySku = new Map();

  add(sku, name, unitPrice) {
    if (this.#productsBySku.has(sku)) {
      throw new DomainError(ErrorCode.DUPLICATE_PRODUCT, `product ${sku} already exists`);
    }
    requirePositive(sku, unitPrice);
    const created = product(sku, name, unitPrice);
    this.#productsBySku.set(sku, created);
    return created;
  }

  /** Changes the list price. Orders keep the unit price they were created with. */
  changePrice(sku, newUnitPrice) {
    requirePositive(sku, newUnitPrice);
    const existing = this.get(sku);
    const updated = product(sku, existing.name, newUnitPrice);
    this.#productsBySku.set(sku, updated);
    return updated;
  }

  get(sku) {
    const found = this.#productsBySku.get(sku);
    if (!found) {
      throw new DomainError(ErrorCode.PRODUCT_NOT_FOUND, `no product ${sku}`);
    }
    return found;
  }

  all() {
    return [...this.#productsBySku.values()];
  }
}

function requirePositive(sku, unitPrice) {
  if (!unitPrice.isPositive) {
    throw new DomainError(ErrorCode.INVALID_PRICE, `price of ${sku} must be positive`);
  }
}
