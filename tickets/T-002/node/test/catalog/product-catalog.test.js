import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ErrorCode, Money, ProductCatalog } from '../../src/index.js';
import { codeOf } from '../support/test-shop.js';

test('finds products by SKU', () => {
  const catalog = new ProductCatalog();
  catalog.add('MUG', 'Enamel mug', Money.ofCents(1250));
  assert.equal(catalog.get('MUG').name, 'Enamel mug');
});

test('refuses unknown and duplicate SKUs', () => {
  const catalog = new ProductCatalog();
  catalog.add('MUG', 'Enamel mug', Money.ofCents(1250));
  assert.equal(codeOf(() => catalog.get('BOWL')), ErrorCode.PRODUCT_NOT_FOUND);
  assert.equal(codeOf(() => catalog.add('MUG', 'Again', Money.ofCents(1))), ErrorCode.DUPLICATE_PRODUCT);
});

test('refuses prices that are not positive', () => {
  const catalog = new ProductCatalog();
  assert.equal(codeOf(() => catalog.add('MUG', 'Enamel mug', Money.ZERO)), ErrorCode.INVALID_PRICE);
});

test('changes the list price', () => {
  const catalog = new ProductCatalog();
  catalog.add('MUG', 'Enamel mug', Money.ofCents(1250));
  catalog.changePrice('MUG', Money.ofCents(1400));
  assert.equal(catalog.get('MUG').unitPrice.cents, 1400);
});
