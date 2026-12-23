import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { Money, QuantityDiscountPromotion } from '../../src/index.js';
import { AcceptanceShop, centsOf } from './acceptance-shop.js';

const item = (sku, quantity, unitCents) => ({ sku, quantity, unitPrice: Money.ofCents(unitCents) });
const rate = (amountCents, basisPoints) => centsOf(Money.ofCents(amountCents).applyRate(basisPoints));

describe('T-003 order amounts', () => {
  let shop;

  beforeEach(() => {
    shop = new AcceptanceShop();
  });

  test('A01 one mug to DE: VAT 2.38, total and capture 14.88', () => {
    const order = shop.confirmed('DE', ['MUG', 1]);
    assert.equal(centsOf(order.pricing.subtotal), 1250);
    assert.equal(centsOf(order.pricing.tax), 238);
    assert.equal(centsOf(order.total), 1488);
    assert.equal(shop.captured(order), 1488);
    assert.equal(centsOf(shop.events.ofType('OrderConfirmed')[0].total), 1488);
  });

  test('A02 six mugs to DE: VAT 12.83, total and capture 80.33', () => {
    const order = shop.confirmed('DE', ['MUG', 6]);
    assert.equal(centsOf(order.pricing.line('MUG').discount), 750);
    assert.equal(centsOf(order.pricing.subtotal), 6750);
    assert.equal(centsOf(order.pricing.tax), 1283);
    assert.equal(centsOf(order.total), 8033);
    assert.equal(shop.captured(order), 8033);
  });

  test('A03 one mug and two caps to DE stay at 36.27', () => {
    const order = shop.confirmed('DE', ['MUG', 1], ['CAP', 2]);
    assert.equal(centsOf(order.pricing.subtotal), 3048);
    assert.equal(centsOf(order.pricing.tax), 579);
    assert.equal(centsOf(order.total), 3627);
    assert.equal(shop.captured(order), 3627);
  });

  test('A04 the quote shows the corrected figures', () => {
    const one = shop.orders.quote(shop.draft('DE', ['MUG', 1]).id);
    assert.equal(centsOf(one.tax), 238);
    assert.equal(centsOf(one.total), 1488);
    const six = shop.orders.quote(shop.draft('DE', ['MUG', 6]).id);
    assert.equal(centsOf(six.tax), 1283);
    assert.equal(centsOf(six.total), 8033);
  });

  test('A05 cancelling the order refunds the corrected total', () => {
    const order = shop.confirmed('DE', ['MUG', 1]);
    shop.events.clear();
    shop.orders.cancel(order.id);
    const payment = shop.payments.paymentFor(order.id);
    assert.equal(centsOf(shop.gateway.refundedAmount(payment.paymentId)), 1488);
    assert.equal(centsOf(payment.net), 0);
    assert.equal(centsOf(shop.events.ofType('OrderCancelled')[0].refund), 1488);
  });

  test('A06 a line discount of exactly half a cent rounds up', () => {
    const breakdown = shop.pricing.price([item('TEE', 10, 1999)], 'FR');
    assert.equal(centsOf(breakdown.line('TEE').gross), 19990);
    assert.equal(centsOf(breakdown.line('TEE').discount), 2999);
    assert.equal(centsOf(breakdown.line('TEE').net), 16991);
    assert.equal(centsOf(breakdown.tax), 3398);
    assert.equal(centsOf(breakdown.total), 20389);
  });

  test('A07 ten tees to FR are charged 203.89', () => {
    const order = shop.confirmed('FR', ['TEE', 10]);
    assert.equal(centsOf(order.pricing.line('TEE').discount), 2999);
    assert.equal(centsOf(order.total), 20389);
    assert.equal(shop.captured(order), 20389);
  });

  test('A08 a half-cent discount and a half-cent tax in one order', () => {
    const breakdown = shop.pricing.price([item('TEE', 10, 1999), item('PIN', 1, 59)], 'DE');
    assert.equal(centsOf(breakdown.line('TEE').discount), 2999);
    assert.equal(centsOf(breakdown.subtotal), 17050);
    assert.equal(centsOf(breakdown.tax), 3240);
    assert.equal(centsOf(breakdown.total), 20290);
  });

  test('A09 promotions round a half-cent discount up', () => {
    assert.equal(centsOf(new QuantityDiscountPromotion('TEE', 3, 1500).discountFor('TEE', 10, Money.ofCents(19990))), 2999);
    assert.equal(centsOf(new QuantityDiscountPromotion('MUG', 1, 1000).discountFor('MUG', 1, Money.ofCents(1255))), 126);
  });

  test('A10 applyRate rounds positive halves away from zero', () => {
    assert.equal(rate(5, 1000), 1);
    assert.equal(rate(15, 1000), 2);
    assert.equal(rate(1250, 1900), 238);
    assert.equal(rate(6750, 1900), 1283);
    assert.equal(rate(19990, 1500), 2999);
  });

  test('A11 applyRate rounds negative halves away from zero', () => {
    assert.equal(rate(-5, 1000), -1);
    assert.equal(rate(-1250, 1900), -238);
    assert.equal(rate(-19990, 1500), -2999);
  });

  test('A12 amounts that are not halves keep their rounding', () => {
    assert.equal(rate(4, 1000), 0);
    assert.equal(rate(6, 1000), 1);
    assert.equal(rate(5997, 1500), 900);
    assert.equal(rate(1798, 2000), 360);
    assert.equal(rate(3048, 1900), 579);
    assert.equal(rate(0, 1900), 0);
    assert.equal(rate(-4, 1000), 0);
    assert.equal(rate(-6, 1000), -1);
    assert.equal(rate(-5997, 1500), -900);
  });
});
