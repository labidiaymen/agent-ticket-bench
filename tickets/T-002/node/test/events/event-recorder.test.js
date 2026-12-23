import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EventBus, EventRecorder } from '../../src/index.js';
import { stockReserved } from '../../src/inventory/inventory-events.js';
import { orderShipped } from '../../src/orders/order-events.js';

test('records events in publication order', () => {
  const bus = new EventBus();
  const recorder = EventRecorder.attachedTo(bus);
  bus.publish(stockReserved('ORD-1', 'MUG', 'WH-NORTH', 1));
  bus.publish(orderShipped('ORD-1'));
  assert.deepEqual(recorder.types(), ['StockReserved', 'OrderShipped']);
});

test('filters by type', () => {
  const bus = new EventBus();
  const recorder = EventRecorder.attachedTo(bus);
  bus.publish(stockReserved('ORD-1', 'MUG', 'WH-NORTH', 1));
  bus.publish(orderShipped('ORD-1'));
  assert.deepEqual(recorder.ofType('OrderShipped'), [{ type: 'OrderShipped', orderId: 'ORD-1' }]);
});

test('delivers to every subscriber', () => {
  const bus = new EventBus();
  const first = [];
  const second = [];
  bus.subscribe((event) => first.push(event.orderId));
  bus.subscribe((event) => second.push(event.orderId));
  bus.publish(orderShipped('ORD-7'));
  assert.deepEqual(first, ['ORD-7']);
  assert.deepEqual(second, ['ORD-7']);
});
