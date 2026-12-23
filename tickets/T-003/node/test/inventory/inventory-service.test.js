import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { ErrorCode, EventBus, EventRecorder, InventoryService } from '../../src/index.js';
import { codeOf } from '../support/test-shop.js';

describe('InventoryService', () => {
  let events;
  let inventory;

  beforeEach(() => {
    const bus = new EventBus();
    events = EventRecorder.attachedTo(bus);
    inventory = new InventoryService(bus);
    inventory.addWarehouse('WH-NORTH');
    inventory.addWarehouse('WH-SOUTH');
    inventory.receive('WH-NORTH', 'MUG', 2);
    inventory.receive('WH-SOUTH', 'MUG', 10);
  });

  const request = (sku, quantity) => [{ sku, quantity }];

  test('sums availability across warehouses', () => {
    assert.equal(inventory.available('MUG'), 12);
    assert.equal(inventory.availableIn('WH-NORTH', 'MUG'), 2);
    assert.equal(inventory.available('TEE'), 0);
  });

  test('reserves from warehouses in the order they were added', () => {
    const reservations = inventory.reserve('ORD-1', request('MUG', 5));
    assert.deepEqual(reservations, [
      { orderId: 'ORD-1', sku: 'MUG', warehouseId: 'WH-NORTH', quantity: 2 },
      { orderId: 'ORD-1', sku: 'MUG', warehouseId: 'WH-SOUTH', quantity: 3 },
    ]);
    assert.equal(inventory.availableIn('WH-NORTH', 'MUG'), 0);
    assert.equal(inventory.availableIn('WH-SOUTH', 'MUG'), 7);
    assert.deepEqual(events.ofType('StockReserved'), [
      { type: 'StockReserved', orderId: 'ORD-1', sku: 'MUG', warehouseId: 'WH-NORTH', quantity: 2 },
      { type: 'StockReserved', orderId: 'ORD-1', sku: 'MUG', warehouseId: 'WH-SOUTH', quantity: 3 },
    ]);
  });

  test('refuses to reserve more than is available and changes nothing', () => {
    assert.equal(codeOf(() => inventory.reserve('ORD-1', request('MUG', 13))), ErrorCode.INSUFFICIENT_STOCK);
    assert.equal(inventory.available('MUG'), 12);
    assert.deepEqual(inventory.reservationsFor('ORD-1'), []);
    assert.deepEqual(events.all(), []);
  });

  test('shipment consumes reservations in allocation order', () => {
    inventory.reserve('ORD-1', request('MUG', 5));
    inventory.commitShipment('ORD-1', 'MUG', 3);
    assert.equal(inventory.onHandIn('WH-NORTH', 'MUG'), 0);
    assert.equal(inventory.onHandIn('WH-SOUTH', 'MUG'), 9);
    assert.equal(inventory.reservedIn('WH-SOUTH', 'MUG'), 2);
    assert.deepEqual(inventory.reservationsFor('ORD-1'), [
      { orderId: 'ORD-1', sku: 'MUG', warehouseId: 'WH-SOUTH', quantity: 2 },
    ]);
    assert.deepEqual(events.ofType('StockShipped'), [
      { type: 'StockShipped', orderId: 'ORD-1', sku: 'MUG', warehouseId: 'WH-NORTH', quantity: 2 },
      { type: 'StockShipped', orderId: 'ORD-1', sku: 'MUG', warehouseId: 'WH-SOUTH', quantity: 1 },
    ]);
  });

  test('refuses to ship more than is reserved', () => {
    inventory.reserve('ORD-1', request('MUG', 2));
    assert.equal(codeOf(() => inventory.commitShipment('ORD-1', 'MUG', 3)), ErrorCode.RESERVATION_NOT_FOUND);
  });

  test('releaseAll returns every reserved unit to its warehouse', () => {
    inventory.reserve('ORD-1', request('MUG', 5));
    events.clear();
    inventory.releaseAll('ORD-1');
    assert.equal(inventory.availableIn('WH-NORTH', 'MUG'), 2);
    assert.equal(inventory.availableIn('WH-SOUTH', 'MUG'), 10);
    assert.deepEqual(inventory.reservationsFor('ORD-1'), []);
    assert.deepEqual(events.ofType('StockReleased'), [
      { type: 'StockReleased', orderId: 'ORD-1', sku: 'MUG', warehouseId: 'WH-NORTH', quantity: 2 },
      { type: 'StockReleased', orderId: 'ORD-1', sku: 'MUG', warehouseId: 'WH-SOUTH', quantity: 3 },
    ]);
  });

  test('refuses unknown warehouses and non-positive quantities', () => {
    assert.equal(codeOf(() => inventory.receive('WH-EAST', 'MUG', 1)), ErrorCode.UNKNOWN_WAREHOUSE);
    assert.equal(codeOf(() => inventory.receive('WH-NORTH', 'MUG', 0)), ErrorCode.INVALID_QUANTITY);
  });
});
