import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDiscount } from '../src/discount.js';

test('no codes keeps total', () => {
  assert.equal(applyDiscount(10000, []), 10000);
});

test('single percent code', () => {
  assert.equal(applyDiscount(10000, ['SAVE10']), 9000);
});

test('single fixed code', () => {
  assert.equal(applyDiscount(2000, ['FLAT500']), 1500);
});

test('fixed code never goes below zero', () => {
  assert.equal(applyDiscount(300, ['FLAT1000']), 0);
});

test('unknown code is ignored', () => {
  assert.equal(applyDiscount(10000, ['NOPE']), 10000);
});

test('percent rounds half up', () => {
  assert.equal(applyDiscount(999, ['SAVE15']), 849);
});
