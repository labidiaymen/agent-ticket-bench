import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Money } from '../../src/index.js';

test('adds, subtracts and multiplies in cents', () => {
  const price = Money.ofCents(1999);
  assert.deepEqual(price.plus(price), Money.ofCents(3998));
  assert.deepEqual(price.minus(Money.ofCents(999)), Money.ofCents(1000));
  assert.deepEqual(price.times(3), Money.ofCents(5997));
});

test('applyRate rounds to the nearest cent', () => {
  assert.equal(Money.ofCents(5997).applyRate(1500).cents, 900);
  assert.equal(Money.ofCents(6).applyRate(1000).cents, 1);
  assert.equal(Money.ofCents(4).applyRate(1000).cents, 0);
});

test('applyRate rounds negative amounts to the nearest cent', () => {
  assert.equal(Money.ofCents(-6).applyRate(1000).cents, -1);
  assert.equal(Money.ofCents(-5997).applyRate(1500).cents, -900);
});

test('compares by amount', () => {
  assert.ok(Money.ofCents(2).isGreaterThan(Money.ofCents(1)));
  assert.ok(Money.ZERO.isZero);
  assert.ok(Money.ofCents(42).equals(Money.ofCents(42)));
});

test('formats as units and cents', () => {
  assert.equal(Money.ofCents(1250).toString(), '12.50');
  assert.equal(Money.ofCents(-5).toString(), '-0.05');
});
