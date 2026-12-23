/** One SKU on an order. The unit price is fixed when the line is first added. */
export class OrderLine {
  #quantity;
  #shippedQuantity = 0;

  constructor(sku, quantity, unitPrice) {
    this.sku = sku;
    this.unitPrice = unitPrice;
    this.#quantity = quantity;
  }

  /** The quantity ordered. */
  get quantity() {
    return this.#quantity;
  }

  get shippedQuantity() {
    return this.#shippedQuantity;
  }

  /** Units still to ship. */
  get unshippedQuantity() {
    return this.#quantity - this.#shippedQuantity;
  }

  /** Called by OrderService only. */
  increaseQuantity(additional) {
    this.#quantity += additional;
  }

  /** Called by OrderService only. */
  recordShipment(shipped) {
    this.#shippedQuantity += shipped;
  }
}
