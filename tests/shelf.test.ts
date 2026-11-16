// Tests for My Shelf (lib/shelf.ts). The shelf sits on top of the saved list:
// a saved product with no shelf details is "later" with no routine, so every
// existing saved product keeps working unchanged.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ENTRY,
  choiceOf,
  entryFor,
  filterIds,
  routineGroups,
  sanitizeShelf,
  withCollectionStatus,
  withRoutine,
  withRoutineChoice,
  withStatus,
  type Shelf,
} from '../lib/shelf';

// ---- product page picker ----

test('"Owned" filter shows the whole collection: owned and currently using products', () => {
  const shelf: Shelf = { a: { status: 'owned', routine: [] }, b: { status: 'using', routine: ['morning'] }, c: DEFAULT_ENTRY };
  assert.deepEqual(filterIds(['a', 'b', 'c'], shelf, 'owned'), ['a', 'b']);
  assert.deepEqual(filterIds(['a', 'b', 'c'], shelf, 'using'), ['b'], 'the Using filter still picks only using products');
  assert.deepEqual(filterIds(['a', 'b', 'c'], shelf, 'later'), ['c']);
});

test('picker routine choices: morning, evening, or both, and back to none', () => {
  const using = withCollectionStatus(DEFAULT_ENTRY, 'using');
  assert.equal(choiceOf(using), null);
  assert.equal(choiceOf(withRoutineChoice(using, 'morning')), 'morning');
  assert.equal(choiceOf(withRoutineChoice(using, 'evening')), 'evening');
  const both = withRoutineChoice(using, 'both');
  assert.equal(choiceOf(both), 'both');
  assert.deepEqual(both.routine, ['morning', 'evening']);
  assert.equal(both.status, 'using');
});

test('choosing a routine on a "later" product marks it "using"', () => {
  assert.deepEqual(withRoutineChoice(DEFAULT_ENTRY, 'both'), { status: 'using', routine: ['morning', 'evening'] });
});

test('only "using" keeps a routine; owned and later clear it', () => {
  const using = { status: 'using' as const, routine: ['evening' as const] };
  assert.deepEqual(withCollectionStatus(using, 'owned'), { status: 'owned', routine: [] });
  assert.deepEqual(withCollectionStatus(using, 'later'), { status: 'later', routine: [] });
  assert.deepEqual(withCollectionStatus(using, 'using'), { status: 'using', routine: ['evening'] });
});

test('the routine choice and the Shelf page routine lists stay in sync', () => {
  const shelf: Shelf = { a: withRoutineChoice(DEFAULT_ENTRY, 'both'), b: withRoutineChoice(DEFAULT_ENTRY, 'evening') };
  assert.deepEqual(routineGroups(['a', 'b'], shelf), { morning: ['a'], evening: ['a', 'b'] });
});

const SAVED = ['a', 'b', 'c'];

test('a saved product with no shelf details is "later" with no routine (existing saves keep working)', () => {
  assert.deepEqual(entryFor({}, 'a'), DEFAULT_ENTRY);
  assert.deepEqual(filterIds(SAVED, {}, 'later'), SAVED);
  assert.deepEqual(routineGroups(SAVED, {}), { morning: [], evening: [] });
});

test('setting a status keeps the saved order and filters correctly', () => {
  const shelf: Shelf = { b: withStatus(DEFAULT_ENTRY, 'owned') };
  assert.deepEqual(filterIds(SAVED, shelf, 'owned'), ['b']);
  assert.deepEqual(filterIds(SAVED, shelf, 'later'), ['a', 'c']);
  assert.deepEqual(filterIds(SAVED, shelf, 'all'), SAVED);
});

test('marking a product "later" clears its routine', () => {
  const using = withRoutine(withStatus(DEFAULT_ENTRY, 'using'), 'morning');
  assert.deepEqual(using.routine, ['morning']);
  assert.deepEqual(withStatus(using, 'later'), { status: 'later', routine: [] });
});

test('adding a routine to a "later" product moves it to "using"', () => {
  assert.deepEqual(withRoutine(DEFAULT_ENTRY, 'evening'), { status: 'using', routine: ['evening'] });
});

test('toggling a routine on and off, always in morning-then-evening order', () => {
  let e = withRoutine(withStatus(DEFAULT_ENTRY, 'owned'), 'evening');
  assert.equal(e.status, 'using', 'assigning a routine to an owned product marks it using');
  e = withRoutine(e, 'morning');
  assert.deepEqual(e.routine, ['morning', 'evening']);
  e = withRoutine(e, 'morning');
  assert.deepEqual(e.routine, ['evening']);
  assert.equal(e.status, 'using', 'toggling off does not change the status');
});

test('routine groups list only "using" products, in the saved order', () => {
  const shelf: Shelf = {
    a: { status: 'using', routine: ['morning', 'evening'] },
    b: { status: 'owned', routine: [] },
    c: { status: 'later', routine: [] },
  };
  assert.deepEqual(routineGroups(SAVED, shelf), { morning: ['a'], evening: ['a'] });
});

test('leaving "using" clears the routine, from the Shelf page or the product page', () => {
  const using = { status: 'using' as const, routine: ['morning' as const, 'evening' as const] };
  assert.deepEqual(withStatus(using, 'owned'), { status: 'owned', routine: [] });
  assert.deepEqual(withCollectionStatus(using, 'later'), { status: 'later', routine: [] });
  assert.deepEqual(withCollectionStatus(using, 'using'), { status: 'using', routine: ['morning', 'evening'] });
});

test('product-page routine choice marks the product "using" even when it was owned', () => {
  const owned = withStatus(DEFAULT_ENTRY, 'owned');
  assert.deepEqual(withRoutineChoice(owned, 'evening'), { status: 'using', routine: ['evening'] });
});

test('stored data: an owned product with a leftover routine is cleaned up on load', () => {
  const clean = sanitizeShelf({ a: { status: 'owned', routine: ['morning'] } }, ['a']);
  assert.deepEqual(clean.a, { status: 'owned', routine: [] });
});

test('storage cleanup drops products that are not saved, bad statuses and bad routines', () => {
  const raw = {
    a: { status: 'using', routine: ['morning', 'lunch', 'morning'] },
    b: { status: 'nonsense', routine: 'evening' },
    z: { status: 'owned', routine: ['evening'] }, // not saved: dropped
    c: 'not an object', // dropped
  };
  const clean = sanitizeShelf(raw, SAVED);
  assert.deepEqual(Object.keys(clean).sort(), ['a', 'b']);
  assert.deepEqual(clean.a, { status: 'using', routine: ['morning'] });
  assert.deepEqual(clean.b, { status: 'later', routine: [] });
});

test('storage cleanup treats missing or broken data as an empty shelf', () => {
  assert.deepEqual(sanitizeShelf(undefined, SAVED), {});
  assert.deepEqual(sanitizeShelf(null, SAVED), {});
  assert.deepEqual(sanitizeShelf('oops', SAVED), {});
  assert.deepEqual(sanitizeShelf([], SAVED), {});
});

// ---- status and category together ----

import { SHELF_CATEGORY_LABEL, categoriesWithItems, shelfCategoryOf, visibleShelfIds } from '../lib/shelf';

const ITEMS = [
  { id: 'm1', category: 'Moisturizer' },
  { id: 's1', category: 'Sunscreen' },
  { id: 'l1', category: 'Lip balm' },
  { id: 'h1', category: 'Shampoo' },
];

test('each product maps to its category group', () => {
  assert.equal(shelfCategoryOf({ category: 'Moisturizer' }), 'Skincare');
  assert.equal(shelfCategoryOf({ category: 'Concealer' }), 'Makeup');
  assert.equal(shelfCategoryOf({ category: 'Shampoo' }), 'Hair');
  assert.equal(shelfCategoryOf({ category: 'Body lotion' }), 'Body');
  assert.equal(SHELF_CATEGORY_LABEL.Hair, 'Haircare');
  assert.equal(SHELF_CATEGORY_LABEL.Body, 'Body care');
});

test('only categories with saved products appear as tabs', () => {
  assert.deepEqual(categoriesWithItems(ITEMS), ['Skincare', 'Hair']);
  assert.deepEqual(categoriesWithItems([]), []);
});

test('status and category filters combine', () => {
  const shelf: Shelf = {
    m1: { status: 'owned', routine: [] },
    s1: { status: 'using', routine: ['morning'] },
    l1: { status: 'later', routine: [] },
    h1: { status: 'owned', routine: [] },
  };
  assert.deepEqual(visibleShelfIds(ITEMS, shelf, 'all', 'all'), ['m1', 's1', 'l1', 'h1']);
  assert.deepEqual(visibleShelfIds(ITEMS, shelf, 'owned', 'Skincare'), ['m1', 's1'], 'sunscreen is "using", which counts as owned');
  assert.deepEqual(visibleShelfIds(ITEMS, shelf, 'owned', 'all'), ['m1', 's1', 'h1'], 'owned includes using');
  assert.deepEqual(visibleShelfIds(ITEMS, shelf, 'later', 'Skincare'), ['l1'], 'lip balm is grouped under Skincare');
  assert.deepEqual(visibleShelfIds(ITEMS, shelf, 'using', 'Skincare'), ['s1']);
});
