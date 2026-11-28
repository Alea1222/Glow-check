// Tests for user-added products (lib/custom.ts): no invented data, duplicates,
// placeholders for missing products, and safe storage.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  allProductsOf,
  findDuplicates,
  hasPrice,
  makeCustomProduct,
  missingDetails,
  sanitizeCustomList,
  savedItemsOf,
  unavailableProduct,
  validateCustom,
} from '../lib/custom';
import { glowScore } from '../lib/scoring';
import { routineSteps } from '../lib/routine';
import type { Product } from '../lib/types';

const catalogProduct = (over: Partial<Product> = {}): Product =>
  ({
    ...makeCustomProduct({ brand: 'CeraVe', name: 'PM Facial Moisturizing Lotion', category: 'Moisturizer' }, 'cerave-pm'),
    source: 'catalog',
    prices: [{ store: 'Amazon', price: 13.62, url: 'https://example.com' }],
    ratingClean: 4.4,
    expertRating: 8,
    ...over,
  }) as Product;

test('a product entered by hand gets only what the user typed', () => {
  const p = makeCustomProduct({ brand: '  Glossier ', name: 'Cloud Paint ', category: 'Blush' });
  assert.equal(p.brand, 'Glossier');
  assert.equal(p.name, 'Cloud Paint');
  assert.equal(p.source, 'user');
  assert.equal(p.ingredients, null, 'no ingredients typed means null, not an invented list');
  assert.equal(p.ratingClean, null);
  assert.equal(p.ratingAll, null);
  assert.equal(p.expertRating, null);
  assert.equal(p.reviewCount, null);
  assert.deepEqual(p.prices, []);
  assert.deepEqual(p.keyIngredients, []);
  assert.equal(hasPrice(p), false);
});

test('ingredients are kept only when typed, and blank lines are dropped', () => {
  const p = makeCustomProduct({ brand: 'X', name: 'Y', category: 'Serum', ingredients: [' Water ', '', 'Glycerin'] });
  assert.deepEqual(p.ingredients, ['Water', 'Glycerin']);
});

test('no Glow Score is made up for a product the user entered', () => {
  const p = makeCustomProduct({ brand: 'X', name: 'Y', category: 'Serum' }, 'custom:test');
  const parts = glowScore(p, [p]);
  assert.equal(parts.score, null);
});

test('validation asks for brand, name and category', () => {
  assert.match(validateCustom({ brand: '', name: 'A', category: 'Serum' }) ?? '', /brand/);
  assert.match(validateCustom({ brand: 'B', name: ' ', category: 'Serum' }) ?? '', /product name/);
  assert.match(validateCustom({ brand: 'B', name: 'A', category: '' }) ?? '', /category/);
  assert.equal(validateCustom({ brand: 'B', name: 'A', category: 'Serum' }), null);
});

test('duplicates ignore case, punctuation and size', () => {
  const catalog = [catalogProduct()];
  const same = findDuplicates({ brand: 'cerave', name: 'PM Facial Moisturizing Lotion!', category: 'Moisturizer' }, catalog);
  assert.equal(same.length, 1);
  const other = findDuplicates({ brand: 'CeraVe', name: 'Hydrating Cleanser', category: 'Cleanser' }, catalog);
  assert.equal(other.length, 0);
  const otherBrand = findDuplicates({ brand: 'Vanicream', name: 'PM Facial Moisturizing Lotion', category: 'Moisturizer' }, catalog);
  assert.equal(otherBrand.length, 0);
});

test('a saved id that cannot be found shows as a placeholder, never disappears', () => {
  const catalog = [catalogProduct()];
  const items = savedItemsOf(['missing-id', 'cerave-pm'], catalog);
  assert.equal(items.length, 2);
  assert.equal(items[0].id, 'missing-id');
  assert.equal(items[0].unavailable, true);
  assert.equal(items[1].id, 'cerave-pm');
});

test('catalogue and user products are merged without duplicate ids', () => {
  const catalog = [catalogProduct()];
  const mine = makeCustomProduct({ brand: 'Me', name: 'Thing', category: 'Serum' }, 'custom:1');
  const all = allProductsOf(catalog, [mine, { ...mine }]);
  assert.equal(all.length, 2);
  assert.equal(all[1].id, 'custom:1');
});

test('missing details are listed in plain words', () => {
  const p = makeCustomProduct({ brand: 'X', name: 'Y', category: 'Serum' });
  assert.deepEqual(missingDetails(p), ['ingredients', 'size', 'price']);
});

test('stored custom products are cleaned up on load', () => {
  const raw = [
    { id: 'custom:a', brand: 'Good', name: 'One', category: 'Serum', ingredients: [' Water ', 42, ''] },
    { id: 'cerave-pm', brand: 'Catalogue', name: 'Not mine', category: 'Serum' },
    { id: 'custom:a', brand: 'Duplicate', name: 'Two', category: 'Serum' },
    { id: 'custom:b', brand: 5, name: 'Bad', category: 'Serum' },
    null,
  ];
  const out = sanitizeCustomList(raw);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'custom:a');
  assert.deepEqual(out[0].ingredients, ['Water']);
  assert.equal(out[0].source, 'user');
  assert.deepEqual(sanitizeCustomList('not a list'), []);
});

test('a product with no category still gets a routine step (Other)', () => {
  const p = makeCustomProduct({ brand: 'X', name: 'Y', category: 'Other' });
  const shelf = { [p.id]: { status: 'using' as const, routine: ['morning' as const] } };
  const steps = routineSteps([p], shelf, 'morning');
  assert.equal(steps.length, 1);
  assert.equal(steps[0].step.key, 'other');
});

test('an unavailable placeholder is marked as such', () => {
  const p = unavailableProduct('gone-id');
  assert.equal(p.unavailable, true);
  assert.equal(p.id, 'gone-id');
});
