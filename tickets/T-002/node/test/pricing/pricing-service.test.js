import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { ErrorCode, Money, PricingService, QuantityDiscountPromotion, TaxTable } from '../../src/index.js';
import { codeOf } from '../support/test-shop.js';

describe('PricingService', () => {
  let pricing;

  beforeEach(() => {
    pricing = new PricingService(new TaxTable().withRate('FR', 2000).withRate('DE', 1900));
    pricing.addPromotion(new QuantityDiscountPromotion('MUG', 3, 1000));
    pricing.addPromotion(new QuantityDiscountPromotion('TEE', 3, 1500));
  });

  const item = (sku, quantity, unitCents) => ({ sku, quantity, unitPrice: Money.ofCents(unitCents) });

  test('prices lines without promotion and adds tax', () => {
    const breakdown = pricing.price([item('CAP', 2, 899)], 'FR');
    assert.equal(breakdown.subtotal.cents, 1798);
    assert.equal(breakdown.tax.cents, 360);
    assert.equal(breakdown.total.cents, 2158);
  });

  test('applies the quantity discount from the threshold', () => {
    const breakdown = pricing.price([item('MUG', 3, 1250)], 'FR');
    assert.equal(breakdown.line('MUG').discount.cents, 375);
    assert.equal(breakdown.line('MUG').net.cents, 3375);
    assert.equal(breakdown.total.cents, 4050);
  });

  test('no discount below the threshold', () => {
    const breakdown = pricing.price([item('MUG', 2, 1250)], 'FR');
    assert.equal(breakdown.line('MUG').discount.cents, 0);
    assert.equal(breakdown.total.cents, 3000);
  });

  test('rounds the discount per line and tax once per order', () => {
    const breakdown = pricing.price([item('TEE', 3, 1999), item('CAP', 1, 899)], 'DE');
    assert.equal(breakdown.line('TEE').discount.cents, 900);
    assert.equal(breakdown.subtotal.cents, 5996);
    assert.equal(breakdown.tax.cents, 1139);
    assert.equal(breakdown.total.cents, 7135);
  });

  test('the largest applicable discount wins', () => {
    pricing.addPromotion(new QuantityDiscountPromotion('MUG', 2, 500));
    pricing.addPromotion(new QuantityDiscountPromotion('MUG', 4, 2000));
    assert.equal(pricing.price([item('MUG', 2, 1250)], 'FR').line('MUG').discount.cents, 125);
    assert.equal(pricing.price([item('MUG', 4, 1250)], 'FR').line('MUG').discount.cents, 1000);
  });

  test('leaves out lines with no quantity and prices nothing as zero', () => {
    const breakdown = pricing.price([item('MUG', 0, 1250)], 'FR');
    assert.deepEqual(breakdown.lines, []);
    assert.equal(breakdown.total.cents, 0);
  });

  test('refuses unknown regions', () => {
    assert.equal(codeOf(() => pricing.price([item('CAP', 1, 899)], 'XX')), ErrorCode.UNKNOWN_TAX_REGION);
  });
});
