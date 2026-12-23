import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { ErrorCode, OrderStatus } from '../../src/index.js';
import { NORTH, SOUTH, TestShop, cents, codeOf } from '../support/test-shop.js';

describe('order lifecycle', () => {
  let shop;

  beforeEach(() => {
    shop = new TestShop();
  });

  test('creates a draft and emits OrderCreated', () => {
    const order = shop.orders.createDraft('CUST-1', 'FR');
    assert.equal(order.id, 'ORD-0001');
    assert.equal(order.status, OrderStatus.DRAFT);
    assert.equal(order.total.cents, 0);
    assert.equal(order.pricing, null);
    assert.deepEqual(shop.events.ofType('OrderCreated'), [
      { type: 'OrderCreated', orderId: 'ORD-0001', customerId: 'CUST-1', region: 'FR' },
    ]);
  });

  test('refuses a draft for an unknown region', () => {
    assert.equal(codeOf(() => shop.orders.createDraft('CUST-1', 'XX')), ErrorCode.UNKNOWN_TAX_REGION);
  });

  test('adding the same SKU twice increases the line', () => {
    const order = shop.draft(['MUG', 1], ['MUG', 2]);
    assert.equal(order.lines.length, 1);
    assert.equal(order.line('MUG').quantity, 3);
  });

  test('refuses invalid lines', () => {
    const order = shop.draft();
    assert.equal(codeOf(() => shop.orders.addLine(order.id, 'MUG', 0)), ErrorCode.INVALID_QUANTITY);
    assert.equal(codeOf(() => shop.orders.addLine(order.id, 'BOWL', 1)), ErrorCode.PRODUCT_NOT_FOUND);
    assert.equal(codeOf(() => shop.orders.addLine('ORD-9999', 'MUG', 1)), ErrorCode.ORDER_NOT_FOUND);
  });

  test('keeps the unit price from when the line was added', () => {
    const order = shop.draft(['MUG', 1]);
    shop.catalog.changePrice('MUG', cents(2000));
    assert.equal(order.line('MUG').unitPrice.cents, 1250);
    assert.equal(shop.orders.quote(order.id).total.cents, 1500);
  });

  test('quotes without changing anything', () => {
    const order = shop.draft(['MUG', 4], ['TEE', 3], ['CAP', 1]);
    const quote = shop.orders.quote(order.id);
    assert.equal(quote.subtotal.cents, 10496);
    assert.equal(quote.tax.cents, 2099);
    assert.equal(quote.total.cents, 12595);
    assert.equal(order.status, OrderStatus.DRAFT);
    assert.equal(shop.inventory.available('MUG'), 12);
  });

  test('confirm reserves stock, captures payment and fixes the price', () => {
    const order = shop.confirmed(['MUG', 4], ['TEE', 3], ['CAP', 1]);
    assert.equal(order.status, OrderStatus.CONFIRMED);
    assert.equal(order.total.cents, 12595);
    assert.equal(shop.payments.paymentFor(order.id).captured.cents, 12595);
    assert.equal(shop.inventory.availableIn(NORTH, 'MUG'), 0);
    assert.equal(shop.inventory.availableIn(SOUTH, 'MUG'), 8);
    assert.equal(shop.inventory.availableIn(NORTH, 'TEE'), 7);
  });

  test('confirm emits reservation, payment and confirmation events', () => {
    const order = shop.draft(['MUG', 4]);
    shop.events.clear();
    shop.orders.confirm(order.id);
    assert.deepEqual(shop.events.types(), ['PaymentCaptured', 'StockReserved', 'StockReserved', 'OrderConfirmed']);
    assert.deepEqual(shop.events.ofType('StockReserved'), [
      { type: 'StockReserved', orderId: order.id, sku: 'MUG', warehouseId: NORTH, quantity: 2 },
      { type: 'StockReserved', orderId: order.id, sku: 'MUG', warehouseId: SOUTH, quantity: 2 },
    ]);
    assert.equal(shop.events.ofType('PaymentCaptured')[0].amount.cents, 5400);
    assert.deepEqual(shop.events.ofType('OrderConfirmed'), [{ type: 'OrderConfirmed', orderId: order.id, total: cents(5400) }]);
  });

  test('refuses to confirm an empty order', () => {
    const order = shop.draft();
    assert.equal(codeOf(() => shop.orders.confirm(order.id)), ErrorCode.EMPTY_ORDER);
  });

  test('refuses to confirm without stock and changes nothing', () => {
    const order = shop.draft(['MUG', 13]);
    shop.events.clear();
    assert.equal(codeOf(() => shop.orders.confirm(order.id)), ErrorCode.INSUFFICIENT_STOCK);
    assert.equal(order.status, OrderStatus.DRAFT);
    assert.equal(shop.inventory.available('MUG'), 12);
    assert.deepEqual(shop.events.all(), []);
  });

  test('a declined payment leaves the order as a draft', () => {
    const order = shop.draft(['MUG', 2]);
    shop.events.clear();
    shop.gateway.declineNextCapture();
    assert.equal(codeOf(() => shop.orders.confirm(order.id)), ErrorCode.PAYMENT_DECLINED);
    assert.equal(order.status, OrderStatus.DRAFT);
    assert.equal(shop.inventory.available('MUG'), 12);
    assert.deepEqual(shop.events.all(), []);
  });

  test('refuses to edit a confirmed order', () => {
    const order = shop.confirmed(['MUG', 1]);
    assert.equal(codeOf(() => shop.orders.addLine(order.id, 'MUG', 1)), ErrorCode.INVALID_ORDER_STATE);
    assert.equal(codeOf(() => shop.orders.confirm(order.id)), ErrorCode.INVALID_ORDER_STATE);
  });

  test('shipping part of an order makes it partially shipped', () => {
    const order = shop.confirmed(['MUG', 4], ['CAP', 1]);
    shop.orders.ship(order.id, 'MUG', 3);
    assert.equal(order.status, OrderStatus.PARTIALLY_SHIPPED);
    assert.equal(order.line('MUG').shippedQuantity, 3);
    assert.equal(order.line('MUG').unshippedQuantity, 1);
    assert.equal(shop.inventory.onHandIn(NORTH, 'MUG'), 0);
    assert.equal(shop.inventory.onHandIn(SOUTH, 'MUG'), 9);
    assert.deepEqual(shop.events.ofType('OrderLineShipped'), [
      { type: 'OrderLineShipped', orderId: order.id, sku: 'MUG', quantity: 3 },
    ]);
  });

  test('shipping everything makes it shipped', () => {
    const order = shop.confirmed(['MUG', 4], ['CAP', 1]);
    shop.orders.ship(order.id, 'MUG', 4);
    shop.orders.ship(order.id, 'CAP', 1);
    assert.equal(order.status, OrderStatus.SHIPPED);
    assert.deepEqual(shop.events.ofType('OrderShipped'), [{ type: 'OrderShipped', orderId: order.id }]);
    assert.deepEqual(shop.inventory.reservationsFor(order.id), []);
  });

  test('refuses to ship more than is left on the line', () => {
    const order = shop.confirmed(['MUG', 4]);
    shop.orders.ship(order.id, 'MUG', 3);
    assert.equal(codeOf(() => shop.orders.ship(order.id, 'MUG', 2)), ErrorCode.SHIPMENT_EXCEEDS_REMAINING);
    assert.equal(codeOf(() => shop.orders.ship(order.id, 'MUG', 0)), ErrorCode.INVALID_QUANTITY);
    assert.equal(codeOf(() => shop.orders.ship(order.id, 'TEE', 1)), ErrorCode.ORDER_LINE_NOT_FOUND);
  });

  test('refuses to ship a draft', () => {
    const order = shop.draft(['MUG', 1]);
    assert.equal(codeOf(() => shop.orders.ship(order.id, 'MUG', 1)), ErrorCode.INVALID_ORDER_STATE);
  });

  test('cancelling a draft closes it without refund', () => {
    const order = shop.draft(['MUG', 1]);
    shop.orders.cancel(order.id);
    assert.equal(order.status, OrderStatus.CANCELLED);
    assert.deepEqual(shop.events.ofType('OrderCancelled'), [{ type: 'OrderCancelled', orderId: order.id, refund: cents(0) }]);
    assert.deepEqual(shop.gateway.refunds(), []);
  });

  test('cancelling a confirmed order refunds everything and releases stock', () => {
    const order = shop.confirmed(['MUG', 4], ['CAP', 1]);
    shop.events.clear();
    shop.orders.cancel(order.id);
    const total = order.total;
    assert.equal(order.status, OrderStatus.CANCELLED);
    assert.equal(shop.inventory.available('MUG'), 12);
    assert.equal(shop.inventory.available('CAP'), 10);
    assert.equal(shop.gateway.refundedAmount(shop.payments.paymentFor(order.id).paymentId).cents, total.cents);
    assert.deepEqual(shop.events.types(), [
      'PaymentRefunded',
      'StockReleased',
      'StockReleased',
      'StockReleased',
      'OrderCancelled',
    ]);
    assert.equal(shop.events.ofType('PaymentRefunded')[0].amount.cents, total.cents);
    assert.equal(shop.events.ofType('StockReleased').length, 3);
    assert.deepEqual(shop.events.ofType('OrderCancelled'), [{ type: 'OrderCancelled', orderId: order.id, refund: total }]);
  });

  test('a declined refund leaves the order confirmed', () => {
    const order = shop.confirmed(['MUG', 2]);
    shop.events.clear();
    shop.gateway.declineNextRefund();
    assert.equal(codeOf(() => shop.orders.cancel(order.id)), ErrorCode.PAYMENT_DECLINED);
    assert.equal(order.status, OrderStatus.CONFIRMED);
    assert.equal(shop.inventory.available('MUG'), 10);
    assert.deepEqual(shop.events.all(), []);
  });

  test('refuses to cancel an order that has started shipping', () => {
    const order = shop.confirmed(['MUG', 4], ['CAP', 1]);
    shop.orders.ship(order.id, 'MUG', 1);
    assert.equal(codeOf(() => shop.orders.cancel(order.id)), ErrorCode.INVALID_ORDER_STATE);
    shop.orders.ship(order.id, 'MUG', 3);
    shop.orders.ship(order.id, 'CAP', 1);
    assert.equal(codeOf(() => shop.orders.cancel(order.id)), ErrorCode.INVALID_ORDER_STATE);
  });

  test('refuses to cancel twice', () => {
    const order = shop.draft(['MUG', 1]);
    shop.orders.cancel(order.id);
    assert.equal(codeOf(() => shop.orders.cancel(order.id)), ErrorCode.INVALID_ORDER_STATE);
  });
});
