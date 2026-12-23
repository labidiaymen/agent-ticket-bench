import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { Money, OrderStatus } from '../../src/index.js';
import { AcceptanceShop, NORTH, SOUTH, codeOf } from './acceptance-shop.js';

const cancel = (...lines) => lines.map(([sku, quantity]) => ({ sku, quantity }));
const released = (events) => events.map((event) => `${event.sku}@${event.warehouseId}x${event.quantity}`);

describe('T-002 partial cancellation', () => {
  let shop;

  beforeEach(() => {
    shop = new AcceptanceShop();
  });

  function assertRefusedWithoutChange(order, expectedCode, request) {
    const before = shop.snapshot(order);
    shop.events.clear();
    assert.equal(codeOf(() => shop.orders.cancelLines(order.id, request)), expectedCode);
    assert.equal(shop.snapshot(order), before);
    assert.deepEqual(shop.events.types(), []);
  }

  test('H01 releases cancelled units to the warehouse they were reserved from', () => {
    const order = shop.confirmed(['MUG', 4]);
    shop.events.clear();
    shop.orders.cancelLines(order.id, cancel(['MUG', 1]));
    assert.equal(shop.inventory.availableIn(NORTH, 'MUG'), 0);
    assert.equal(shop.inventory.reservedIn(NORTH, 'MUG'), 2);
    assert.equal(shop.inventory.availableIn(SOUTH, 'MUG'), 9);
    assert.equal(shop.inventory.reservedIn(SOUTH, 'MUG'), 1);
    assert.deepEqual(released(shop.events.ofType('StockReleased')), ['MUG@WH-SOUTHx1']);
  });

  test('H02 releases across warehouses in reverse allocation order', () => {
    const order = shop.confirmed(['MUG', 4]);
    shop.events.clear();
    shop.orders.cancelLines(order.id, cancel(['MUG', 3]));
    assert.equal(shop.inventory.availableIn(NORTH, 'MUG'), 1);
    assert.equal(shop.inventory.availableIn(SOUTH, 'MUG'), 10);
    assert.deepEqual(released(shop.events.ofType('StockReleased')), ['MUG@WH-SOUTHx2', 'MUG@WH-NORTHx1']);
  });

  test('H03 never releases units that have shipped', () => {
    const order = shop.confirmed(['MUG', 4], ['CAP', 1]);
    shop.orders.ship(order.id, 'MUG', 1);
    shop.events.clear();
    shop.orders.cancelLines(order.id, cancel(['MUG', 3]));
    assert.equal(shop.inventory.onHandIn(NORTH, 'MUG'), 1);
    assert.equal(shop.inventory.reservedIn(NORTH, 'MUG'), 0);
    assert.equal(shop.inventory.onHandIn(SOUTH, 'MUG'), 10);
    assert.equal(shop.inventory.reservedIn(SOUTH, 'MUG'), 0);
    assert.deepEqual(released(shop.events.ofType('StockReleased')), ['MUG@WH-SOUTHx2', 'MUG@WH-NORTHx1']);
    assert.equal(shop.inventory.reservedIn(NORTH, 'CAP'), 1);
  });

  test('H04 a line that stays at the threshold keeps its discount', () => {
    const order = shop.confirmed(['MUG', 5]);
    assert.equal(order.total.cents, 6750);
    const refund = shop.orders.cancelLines(order.id, cancel(['MUG', 1]));
    assert.equal(refund.cents, 1350);
    assert.equal(order.total.cents, 5400);
    assert.equal(order.pricing.line('MUG').discount.cents, 500);
  });

  test('H05 a line that drops below the threshold loses its discount', () => {
    const order = shop.confirmed(['MUG', 3]);
    assert.equal(order.total.cents, 4050);
    const refund = shop.orders.cancelLines(order.id, cancel(['MUG', 1]));
    assert.equal(refund.cents, 1050);
    assert.equal(order.total.cents, 3000);
    assert.equal(order.pricing.line('MUG').discount.cents, 0);
  });

  test('H06 refund is the current total minus the new total with tax and rounding', () => {
    const order = shop.confirmed(['MUG', 4], ['TEE', 3], ['CAP', 1]);
    assert.equal(order.total.cents, 12595);
    const refund = shop.orders.cancelLines(order.id, cancel(['TEE', 1], ['CAP', 1]));
    assert.equal(refund.cents, 2397);
    assert.equal(order.total.cents, 10198);
    assert.equal(order.pricing.tax.cents, 1700);
  });

  test('H07 the refund goes through the payment gateway', () => {
    const order = shop.confirmed(['MUG', 3]);
    const paymentId = shop.payments.paymentFor(order.id).paymentId;
    shop.events.clear();
    shop.orders.cancelLines(order.id, cancel(['MUG', 1]));
    assert.deepEqual(
      shop.gateway.refunds().map((refund) => [refund.refundId, refund.paymentId, refund.amount.cents]),
      [['REF-0001', paymentId, 1050]],
    );
    assert.equal(shop.payments.paymentFor(order.id).refunded.cents, 1050);
    assert.equal(shop.payments.paymentFor(order.id).net.cents, 3000);
    assert.deepEqual(
      shop.events
        .ofType('PaymentRefunded')
        .map((event) => [event.orderId, event.paymentId, event.refundId, event.amount.cents]),
      [[order.id, paymentId, 'REF-0001', 1050]],
    );
  });

  test('H08 the line keeps its ordered quantity and tracks the cancelled units', () => {
    const order = shop.confirmed(['MUG', 4]);
    shop.orders.cancelLines(order.id, cancel(['MUG', 1]));
    assert.equal(order.line('MUG').quantity, 4);
    assert.equal(order.line('MUG').cancelledQuantity, 1);
    assert.equal(order.line('MUG').unshippedQuantity, 3);
    assert.equal(order.pricing.line('MUG').quantity, 3);
    assert.equal(order.total.cents, 4050);
    assert.equal(order.status, OrderStatus.CONFIRMED);
  });

  test('H09 publishes one OrderLinesCancelled with the lines, the refund and the new total', () => {
    const order = shop.confirmed(['MUG', 4], ['TEE', 3], ['CAP', 1]);
    shop.orders.cancelLines(order.id, cancel(['TEE', 1], ['CAP', 1]));
    const published = shop.events.ofType('OrderLinesCancelled');
    assert.equal(published.length, 1);
    const [event] = published;
    assert.equal(event.orderId, order.id);
    assert.deepEqual(
      event.lines.map((line) => `${line.sku}:${line.quantity}`),
      ['TEE:1', 'CAP:1'],
    );
    assert.equal(event.refund.cents, 2397);
    assert.equal(event.newTotal.cents, 10198);
  });

  test('H10 emits the existing stock and payment events and nothing else', () => {
    const order = shop.confirmed(['MUG', 4]);
    shop.events.clear();
    shop.orders.cancelLines(order.id, cancel(['MUG', 1]));
    assert.deepEqual([...shop.events.types()].sort(), ['OrderLinesCancelled', 'PaymentRefunded', 'StockReleased']);
    assert.equal(shop.events.ofType('PaymentRefunded')[0].amount.cents, 1350);
    assert.equal(shop.events.ofType('StockReleased')[0].orderId, order.id);
  });

  test('H11 a partially shipped order stays partially shipped while units remain', () => {
    const order = shop.confirmed(['MUG', 4], ['CAP', 1]);
    shop.orders.ship(order.id, 'MUG', 2);
    const refund = shop.orders.cancelLines(order.id, cancel(['MUG', 1]));
    assert.equal(order.status, OrderStatus.PARTIALLY_SHIPPED);
    assert.equal(refund.cents, 1350);
    assert.equal(order.total.cents, 5129);
  });

  test('H12 cancelling every unit of a confirmed order cancels it', () => {
    const order = shop.confirmed(['MUG', 4], ['CAP', 1]);
    shop.events.clear();
    const refund = shop.orders.cancelLines(order.id, cancel(['MUG', 4], ['CAP', 1]));
    assert.equal(refund.cents, 6479);
    assert.equal(order.status, OrderStatus.CANCELLED);
    assert.equal(order.total.cents, 0);
    assert.equal(shop.inventory.available('MUG'), 12);
    assert.equal(shop.inventory.available('CAP'), 10);
    assert.deepEqual(
      shop.events.ofType('OrderCancelled').map((event) => [event.orderId, event.refund.cents]),
      [[order.id, 6479]],
    );
    const types = shop.events.types();
    assert.ok(types.indexOf('OrderLinesCancelled') < types.indexOf('OrderCancelled'));
    assert.equal(shop.events.ofType('OrderLinesCancelled')[0].refund.cents, 6479);
  });

  test('H13 cancelling every unshipped unit of a partially shipped order ships it', () => {
    const order = shop.confirmed(['MUG', 4], ['CAP', 1]);
    shop.orders.ship(order.id, 'MUG', 2);
    shop.events.clear();
    const refund = shop.orders.cancelLines(order.id, cancel(['MUG', 2], ['CAP', 1]));
    assert.equal(refund.cents, 3479);
    assert.equal(order.total.cents, 3000);
    assert.equal(order.status, OrderStatus.SHIPPED);
    assert.deepEqual(
      shop.events.ofType('OrderShipped').map((event) => event.orderId),
      [order.id],
    );
    assert.deepEqual(shop.events.ofType('OrderCancelled'), []);
    const types = shop.events.types();
    assert.ok(types.indexOf('OrderLinesCancelled') < types.indexOf('OrderShipped'));
    assert.equal(shop.inventory.availableIn(SOUTH, 'MUG'), 10);
    assert.equal(shop.inventory.availableIn(NORTH, 'CAP'), 5);
  });

  test('H14 refuses to cancel shipped units and changes nothing', () => {
    const order = shop.confirmed(['MUG', 4]);
    shop.orders.ship(order.id, 'MUG', 2);
    assertRefusedWithoutChange(order, 'CANCEL_SHIPPED_UNITS', cancel(['MUG', 3]));
  });

  test('H15 refuses to cancel more units than remain and changes nothing', () => {
    const order = shop.confirmed(['MUG', 4]);
    assertRefusedWithoutChange(order, 'CANCEL_EXCEEDS_REMAINING', cancel(['MUG', 5]));
  });

  test('H16 refuses a draft order', () => {
    const order = shop.draft(['MUG', 2]);
    assertRefusedWithoutChange(order, 'INVALID_ORDER_STATE', cancel(['MUG', 1]));
  });

  test('H17 refuses a cancelled order', () => {
    const order = shop.confirmed(['MUG', 2]);
    shop.orders.cancel(order.id);
    assertRefusedWithoutChange(order, 'INVALID_ORDER_STATE', cancel(['MUG', 1]));
  });

  test('H18 refuses a shipped order', () => {
    const order = shop.confirmed(['MUG', 2]);
    shop.orders.ship(order.id, 'MUG', 2);
    assertRefusedWithoutChange(order, 'INVALID_ORDER_STATE', cancel(['MUG', 1]));
  });

  test('H19 one invalid line refuses the whole request', () => {
    const order = shop.confirmed(['MUG', 4], ['CAP', 1]);
    assertRefusedWithoutChange(order, 'ORDER_LINE_NOT_FOUND', cancel(['MUG', 1], ['TEE', 1]));
    assertRefusedWithoutChange(order, 'CANCEL_EXCEEDS_REMAINING', cancel(['MUG', 1], ['CAP', 2]));
    assert.equal(order.line('MUG').cancelledQuantity, 0);
  });

  test('H20 refuses quantities that are not positive', () => {
    const order = shop.confirmed(['MUG', 4]);
    assertRefusedWithoutChange(order, 'INVALID_QUANTITY', cancel(['MUG', 0]));
    assertRefusedWithoutChange(order, 'INVALID_QUANTITY', cancel(['MUG', -1]));
  });

  test('H21 a declined refund changes nothing', () => {
    const order = shop.confirmed(['MUG', 4]);
    shop.gateway.declineNextRefund();
    assertRefusedWithoutChange(order, 'PAYMENT_DECLINED', cancel(['MUG', 1]));
  });

  test('H22 a second cancellation refunds against the total left by the first', () => {
    const order = shop.confirmed(['MUG', 4]);
    assert.equal(shop.orders.cancelLines(order.id, cancel(['MUG', 1])).cents, 1350);
    assert.equal(shop.orders.cancelLines(order.id, cancel(['MUG', 1])).cents, 1050);
    assert.equal(order.total.cents, 3000);
    assert.equal(order.line('MUG').cancelledQuantity, 2);
    assert.equal(shop.payments.paymentFor(order.id).refunded.cents, 2400);
    assertRefusedWithoutChange(order, 'CANCEL_EXCEEDS_REMAINING', cancel(['MUG', 3]));
  });

  test('H23 uses the unit price the order was confirmed with', () => {
    const order = shop.confirmed(['MUG', 3]);
    shop.catalog.changePrice('MUG', Money.ofCents(2000));
    const refund = shop.orders.cancelLines(order.id, cancel(['MUG', 1]));
    assert.equal(refund.cents, 1050);
    assert.equal(order.total.cents, 3000);
  });

  test('H24 shipping after a cancellation only allows the units that are left', () => {
    const order = shop.confirmed(['MUG', 4], ['CAP', 1]);
    shop.orders.cancelLines(order.id, cancel(['MUG', 1]));
    assert.equal(codeOf(() => shop.orders.ship(order.id, 'MUG', 4)), 'SHIPMENT_EXCEEDS_REMAINING');
    shop.orders.ship(order.id, 'MUG', 3);
    assert.equal(order.status, OrderStatus.PARTIALLY_SHIPPED);
    shop.orders.ship(order.id, 'CAP', 1);
    assert.equal(order.status, OrderStatus.SHIPPED);
    assert.equal(shop.events.ofType('OrderShipped').length, 1);
    assert.deepEqual(shop.inventory.reservationsFor(order.id), []);
  });

  test('H25 cancelling the whole order afterwards refunds only what is left', () => {
    const order = shop.confirmed(['MUG', 4], ['CAP', 1]);
    const paymentId = shop.payments.paymentFor(order.id).paymentId;
    shop.orders.cancelLines(order.id, cancel(['MUG', 1]));
    shop.orders.cancel(order.id);
    assert.equal(order.status, OrderStatus.CANCELLED);
    assert.deepEqual(
      shop.events.ofType('OrderCancelled').map((event) => [event.orderId, event.refund.cents]),
      [[order.id, 5129]],
    );
    assert.equal(shop.gateway.refundedAmount(paymentId).cents, 6479);
    assert.equal(shop.inventory.available('MUG'), 12);
    assert.equal(shop.inventory.available('CAP'), 10);
  });
});
