// Tests for the home page picks (lib/home.ts), using the real catalogue in data/seed.json.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import seed from '../data/seed.json';
import { awardWinners, routineGaps, spendLess, STARTER_STEPS, starterRoutine, underBudget } from '../lib/home';
import { lowestPrice, matchFor } from '../lib/scoring';
import { withViewed } from '../lib/recent';
import { CATEGORY_TREE, DEFAULT_PROFILE, categoryFromSlug, groupFromSlug } from '../lib/constants';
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

// ---- starter routine, recently viewed, group pages ----

test('starter routine: the best match for cleanse, moisturize and sunscreen, in that order', () => {
  const picks = starterRoutine(products, DEFAULT_PROFILE, {})!;
  assert.deepEqual(picks.map((x) => x.product.category), STARTER_STEPS.map((s) => s.category));
  for (const x of picks) {
    const best = Math.max(...products.filter((p) => p.category === x.product.category).map((p) => matchFor(p, DEFAULT_PROFILE).match));
    assert.equal(x.match, best, x.product.id);
  }
  assert.deepEqual(picks[2].routines, ['morning'], 'sunscreen goes in the morning');
  assert.deepEqual(picks[1].routines, ['morning', 'evening'], 'on a tie, a moisturizer for morning and night wins over a PM-only one');
});

test('starter routine: hidden once someone uses a product, or when a step has no products', () => {
  assert.equal(starterRoutine(products, DEFAULT_PROFILE, { x: { status: 'using', routine: ['morning'] } }), null);
  assert.equal(starterRoutine(products.filter((p) => p.category !== 'Sunscreen'), DEFAULT_PROFILE, {}), null);
  assert.notEqual(starterRoutine(products, DEFAULT_PROFILE, { x: { status: 'later', routine: [] } }), null, 'a wishlist item doesn’t count as using');
});

test('recently viewed: newest first, no duplicates, capped', () => {
  assert.deepEqual(withViewed(['a', 'b', 'c'], 'b'), ['b', 'a', 'c']);
  assert.deepEqual(withViewed(['a', 'b'], 'c', 2), ['c', 'a']);
});

test('group pages: each big group has a slug that never clashes with a product type', () => {
  for (const g of Object.keys(CATEGORY_TREE)) {
    const slug = g.toLowerCase();
    assert.equal(groupFromSlug(slug), g);
    assert.equal(categoryFromSlug(slug), null, `${g} is also a type`);
  }
  assert.equal(groupFromSlug('sunscreen'), null);
});
