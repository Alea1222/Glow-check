// Tests for the home page picks (lib/home.ts), using the real catalogue in data/seed.json.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import seed from '../data/seed.json';
import { awardWinners, routineGaps, spendLess, underBudget } from '../lib/home';
import { lowestPrice } from '../lib/scoring';
import type { Product } from '../lib/types';

const products = (seed as unknown as { products: Product[] }).products;

test('spend less: every pick is cheaper, same category, biggest saving first, no repeats', () => {
  const picks = spendLess(products);
  assert.ok(picks.length > 0, 'the catalogue has at least one cheaper pick');
  for (const { from, dupe } of picks) {
    assert.equal(dupe.product.category, from.category);
    assert.ok(lowestPrice(dupe.product).price < lowestPrice(from).price);
  }
  const saves = picks.map((x) => x.dupe.save);
  assert.deepEqual(saves, [...saves].sort((a, b) => b - a));
  const ids = picks.map((x) => x.dupe.product.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('under $15: only products at or under the cap', () => {
  const picks = underBudget(products, 15);
  assert.ok(picks.length > 0);
  assert.ok(picks.every((p) => lowestPrice(p).price <= 15));
  assert.deepEqual(underBudget(products, 1), [], 'nothing under $1');
});

test('award winners: only products with awards, newest first', () => {
  assert.deepEqual(awardWinners(products).filter((p) => !(p.awards ?? []).length), []);
  const a = { ...products[0], id: 'a', awards: [{ name: 'Test', year: 2023, url: 'https://example.com' }] };
  const b = { ...products[1], id: 'b', awards: [{ name: 'Test', year: 2025, url: 'https://example.com' }] };
  assert.deepEqual(awardWinners([a, b, products[2]]).map((p) => p.id), ['b', 'a']);
});

test('routine gaps: missing sunscreen and cleanser for a moisturizer-only routine', () => {
  const m = products.find((p) => p.category === 'Moisturizer')!;
  const gaps = routineGaps(products, [m.id], { [m.id]: { status: 'using', routine: ['morning', 'evening'] } });
  assert.deepEqual(gaps.map((g) => g.label), ['Sunscreen', 'Cleanser']);
  assert.equal(gaps[0].routine, 'morning');
  assert.equal(gaps[0].available, products.filter((p) => p.category === 'Sunscreen').length);
});

test('routine gaps: nothing for someone without a routine', () => {
  assert.deepEqual(routineGaps(products, [], {}), []);
});
