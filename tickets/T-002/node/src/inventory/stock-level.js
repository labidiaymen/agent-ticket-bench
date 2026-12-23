/** Stock of one SKU in one warehouse. Reserved units are on hand but promised to an order. */
export class StockLevel {
  #onHand = 0;
  #reserved = 0;

  constructor(warehouseId, sku) {
    this.warehouseId = warehouseId;
    this.sku = sku;
  }

  get onHand() {
    return this.#onHand;
  }

  get reserved() {
    return this.#reserved;
  }

  get available() {
    return this.#onHand - this.#reserved;
  }

  receive(quantity) {
    this.#onHand += quantity;
  }

  reserve(quantity) {
    this.#reserved += quantity;
  }

  release(quantity) {
    this.#reserved -= quantity;
  }

  ship(quantity) {
    this.#reserved -= quantity;
    this.#onHand -= quantity;
  }
}
