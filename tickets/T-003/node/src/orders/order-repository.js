import { DomainError } from '../common/domain-error.js';
import { ErrorCode } from '../common/error-codes.js';

export class OrderRepository {
  #ordersById = new Map();

  save(order) {
    this.#ordersById.set(order.id, order);
  }

  findById(orderId) {
    return this.#ordersById.get(orderId) ?? null;
  }

  get(orderId) {
    const order = this.findById(orderId);
    if (!order) {
      throw new DomainError(ErrorCode.ORDER_NOT_FOUND, `no order ${orderId}`);
    }
    return order;
  }

  all() {
    return [...this.#ordersById.values()];
  }
}
