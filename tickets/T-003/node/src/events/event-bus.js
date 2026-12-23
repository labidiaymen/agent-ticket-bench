/**
 * Synchronous, in-process publish and subscribe. Subscribers are called in subscription order.
 *
 * Events are frozen plain objects with a `type` and an `orderId`, created by the factory
 * functions of the module that owns them (orders, inventory, payments).
 */
export class EventBus {
  #subscribers = [];

  subscribe(subscriber) {
    this.#subscribers.push(subscriber);
  }

  publish(event) {
    for (const subscriber of [...this.#subscribers]) {
      subscriber(event);
    }
  }
}

/** Builds an immutable event object. */
export function domainEvent(type, fields) {
  return Object.freeze({ type, ...fields });
}
