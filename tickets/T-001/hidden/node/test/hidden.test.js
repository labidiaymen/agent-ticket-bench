import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDiscount } from '../src/discount.js';

test('example 1: two percent codes', () => {
  assert.equal(applyDiscount(10000, ['SAVE10', 'SAVE20']), 7000);
});

test('example 2: fixed and percent', () => {
  assert.equal(applyDiscount(5000, ['FLAT500', 'SAVE10']), 4000);
});

test('example 3: rounding with a stack', () => {
  assert.equal(applyDiscount(1005, ['SAVE10', 'SAVE20']), 703);
});

test('three percent codes', () => {
  assert.equal(applyDiscount(2000, ['SAVE10', 'SAVE15', 'SAVE20']), 1100);
});

test('stacked codes never below zero', () => {
  assert.equal(applyDiscount(1000, ['SAVE20', 'FLAT1000']), 0);
});

test('order of codes does not matter', () => {
  assert.equal(applyDiscount(10000, ['SAVE20', 'SAVE10']), 7000);
  assert.equal(applyDiscount(5000, ['SAVE10', 'FLAT500']), 4000);
});

test('each percent amount rounds half up', () => {
  assert.equal(applyDiscount(999, ['SAVE15', 'SAVE10']), 749);
});

test('unknown codes are ignored in a stack', () => {
  assert.equal(applyDiscount(10000, ['BOGUS', 'SAVE10', 'SAVE20']), 7000);
});
