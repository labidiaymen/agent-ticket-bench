import { DomainError } from '../common/domain-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { StockLevel } from './stock-level.js';
import { reservation, stockReleased, stockReserved, stockShipped } from './inventory-events.js';

/**
 * Stock per warehouse and reservations per order.
 *
 * Warehouses are used in the order they were added: a reservation takes what it can from the
 * first warehouse, then the next. An order's reservations are kept in allocation order.
 * Requests are arrays of { sku, quantity }.
 */
export class InventoryService {
  #eventBus;
  #warehouseIds = [];
  #levels = new Map();
  #reservationsByOrder = new Map();

  constructor(eventBus) {
    this.#eventBus = eventBus;
  }

  addWarehouse(warehouseId) {
    if (!this.#warehouseIds.includes(warehouseId)) {
      this.#warehouseIds.push(warehouseId);
    }
  }

  warehouses() {
    return [...this.#warehouseIds];
  }

  /** Goods arriving at a warehouse. Not tied to an order, so no event. */
  receive(warehouseId, sku, quantity) {
    this.#requireWarehouse(warehouseId);
    requirePositive(quantity);
    this.#level(warehouseId, sku).receive(quantity);
  }

  available(sku) {
    return this.#warehouseIds.reduce((total, warehouseId) => total + this.#level(warehouseId, sku).available, 0);
  }

  availableIn(warehouseId, sku) {
    this.#requireWarehouse(warehouseId);
    return this.#level(warehouseId, sku).available;
  }

  onHandIn(warehouseId, sku) {
    this.#requireWarehouse(warehouseId);
    return this.#level(warehouseId, sku).onHand;
  }

  reservedIn(warehouseId, sku) {
    this.#requireWarehouse(warehouseId);
    return this.#level(warehouseId, sku).reserved;
  }

  /** Throws INSUFFICIENT_STOCK unless every requested quantity can be reserved. Changes nothing. */
  ensureAvailable(requests) {
    for (const { sku, quantity } of requests) {
      requirePositive(quantity);
      const available = this.available(sku);
      if (available < quantity) {
        throw new DomainError(ErrorCode.INSUFFICIENT_STOCK, `need ${quantity} of ${sku}, ${available} available`);
      }
    }
  }

  /** Reserves every requested quantity or nothing. Emits one StockReserved per warehouse used. */
  reserve(orderId, requests) {
    this.ensureAvailable(requests);
    const created = [];
    for (const { sku, quantity } of requests) {
      let outstanding = quantity;
      for (const warehouseId of this.#warehouseIds) {
        if (outstanding === 0) {
          break;
        }
        const stockLevel = this.#level(warehouseId, sku);
        const taken = Math.min(outstanding, stockLevel.available);
        if (taken === 0) {
          continue;
        }
        stockLevel.reserve(taken);
        outstanding -= taken;
        created.push(reservation(orderId, sku, warehouseId, taken));
      }
    }
    this.#reservationList(orderId).push(...created);
    for (const reserved of created) {
      this.#eventBus.publish(stockReserved(orderId, reserved.sku, reserved.warehouseId, reserved.quantity));
    }
    return created;
  }

  reservationsFor(orderId) {
    return [...(this.#reservationsByOrder.get(orderId) ?? [])];
  }

  /**
   * Turns reserved units into shipped units, consuming the order's reservations for the SKU in
   * allocation order (first warehouse first). Emits one StockShipped per warehouse used.
   */
  commitShipment(orderId, sku, quantity) {
    requirePositive(quantity);
    const reservations = this.#reservationList(orderId);
    const reservedForSku = sumFor(reservations, sku);
    if (reservedForSku < quantity) {
      throw new DomainError(
        ErrorCode.RESERVATION_NOT_FOUND,
        `order ${orderId} has ${reservedForSku} of ${sku} reserved, ${quantity} requested`,
      );
    }
    const shipped = [];
    let outstanding = quantity;
    for (let index = 0; index < reservations.length && outstanding > 0; index++) {
      const current = reservations[index];
      if (current.sku !== sku) {
        continue;
      }
      const taken = Math.min(outstanding, current.quantity);
      this.#level(current.warehouseId, sku).ship(taken);
      outstanding -= taken;
      shipped.push(stockShipped(orderId, sku, current.warehouseId, taken));
      if (replaceOrRemove(reservations, index, current.quantity - taken)) {
        index--;
      }
    }
    shipped.forEach((event) => this.#eventBus.publish(event));
  }

  /**
   * Releases part of an order's reservation for one SKU, newest allocation first. Emits one
   * StockReleased per warehouse that gets units back.
   */
  release(orderId, sku, quantity) {
    requirePositive(quantity);
    const reservations = this.#reservationList(orderId);
    const reservedForSku = sumFor(reservations, sku);
    if (reservedForSku < quantity) {
      throw new DomainError(
        ErrorCode.RESERVATION_NOT_FOUND,
        `order ${orderId} has ${reservedForSku} of ${sku} reserved, ${quantity} to release`,
      );
    }
    const released = [];
    let outstanding = quantity;
    for (let index = reservations.length - 1; index >= 0 && outstanding > 0; index--) {
      const current = reservations[index];
      if (current.sku !== sku) {
        continue;
      }
      const given = Math.min(outstanding, current.quantity);
      this.#level(current.warehouseId, sku).release(given);
      outstanding -= given;
      released.push(stockReleased(orderId, sku, current.warehouseId, given));
      replaceOrRemove(reservations, index, current.quantity - given);
    }
    released.forEach((event) => this.#eventBus.publish(event));
  }

  /** Releases everything still reserved for the order. Emits one StockReleased per reservation. */
  releaseAll(orderId) {
    const reservations = this.#reservationsByOrder.get(orderId);
    if (!reservations) {
      return;
    }
    this.#reservationsByOrder.delete(orderId);
    for (const current of reservations) {
      this.#level(current.warehouseId, current.sku).release(current.quantity);
    }
    for (const current of reservations) {
      this.#eventBus.publish(stockReleased(orderId, current.sku, current.warehouseId, current.quantity));
    }
  }

  #reservationList(orderId) {
    if (!this.#reservationsByOrder.has(orderId)) {
      this.#reservationsByOrder.set(orderId, []);
    }
    return this.#reservationsByOrder.get(orderId);
  }

  #level(warehouseId, sku) {
    const key = `${warehouseId}/${sku}`;
    if (!this.#levels.has(key)) {
      this.#levels.set(key, new StockLevel(warehouseId, sku));
    }
    return this.#levels.get(key);
  }

  #requireWarehouse(warehouseId) {
    if (!this.#warehouseIds.includes(warehouseId)) {
      throw new DomainError(ErrorCode.UNKNOWN_WAREHOUSE, `no warehouse ${warehouseId}`);
    }
  }
}

function sumFor(reservations, sku) {
  return reservations.filter((current) => current.sku === sku).reduce((total, current) => total + current.quantity, 0);
}

/** Returns true when the reservation was removed. */
function replaceOrRemove(reservations, index, remaining) {
  if (remaining === 0) {
    reservations.splice(index, 1);
    return true;
  }
  const current = reservations[index];
  reservations[index] = reservation(current.orderId, current.sku, current.warehouseId, remaining);
  return false;
}

function requirePositive(quantity) {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new DomainError(ErrorCode.INVALID_QUANTITY, `quantity must be a positive integer, got ${quantity}`);
  }
}
