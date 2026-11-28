// Tests for the pairing checks (lib/pairing.ts) and "How this fits your routine" (lib/fit.ts).
// The products here are made up for the tests; they are not catalogue data.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseOf, checkPair, groupsOf } from '../lib/pairing';
import { fitFor, suggestedRoutines } from '../lib/fit';
import type { Shelf } from '../lib/shelf';

const make = (id: string, category: string, actives: string[] = [], ingredients: string[] | null = null) => ({
  id,
  name: id,
  brand: 'Test',
  category,
  actives,
  keyIngredients: [],
  ingredients,
});

test('base: silicone near the top wins, then water first, then oil first', () => {
  assert.equal(baseOf({ ingredients: ['Water', 'Glycerin', 'Dimethicone'] }), 'silicone');
  assert.equal(baseOf({ ingredients: ['Aqua/Water/Eau', 'Glycerin', 'Niacinamide'] }), 'water');
  assert.equal(baseOf({ ingredients: ['Squalane', 'Tocopherol'] }), 'oil');
  assert.equal(baseOf({ ingredients: ['Water', 'A', 'B', 'C', 'D', 'Dimethicone'] }), 'water', 'a silicone low in the list does not count');
  assert.equal(baseOf({ ingredients: null }), null, 'no list: unknown, never guessed');
  assert.equal(baseOf({ ingredients: [], base: 'oil' }), 'oil', 'a base set by hand wins');
});

test('base: a sunscreen’s leading active filters (with %) are skipped', () => {
  assert.equal(baseOf({ ingredients: ['Zinc Oxide 10%', 'Water', 'Glycerin', 'Niacinamide'] }), 'water');
  assert.equal(baseOf({ ingredients: ['Avobenzone 3%', 'Homosalate 10%', 'Water', 'Dimethicone'] }), 'silicone');
  assert.equal(baseOf({ ingredients: ['Avobenzone 3%', 'Homosalate 10%'] }), null, 'actives only: unknown');
});

test('actives are found in the full list, actives or key ingredients', () => {
  assert.deepEqual([...groupsOf(make('r', 'Serum', ['retinol']))], ['retinoid']);
  assert.deepEqual([...groupsOf(make('v', 'Serum', [], ['Water', 'Ascorbic Acid']))], ['vitc']);
  assert.equal(groupsOf(make('m', 'Moisturizer', ['ceramides', 'niacinamide'])).size, 0);
});

test('retinoid + acid, benzoyl peroxide + vitamin C, and two acids get a caution', () => {
  const texts = (a: ReturnType<typeof make>, b: ReturnType<typeof make>) => checkPair(a, b).notes.map((n) => n.text);
  assert.ok(texts(make('r', 'Serum', ['retinol']), make('a', 'Toner', ['glycolic acid'])).some((t) => t.includes('retinoid and an exfoliating acid')));
  assert.ok(texts(make('bp', 'Cleanser', ['benzoyl peroxide']), make('c', 'Serum', ['vitamin c'])).some((t) => t.includes('break down vitamin C')));
  assert.ok(texts(make('a1', 'Toner', ['salicylic acid']), make('a2', 'Serum', ['lactic acid'])).some((t) => t.includes('Two exfoliating')));
});

test('benzoyl peroxide with adapalene is not flagged; with tretinoin it is', () => {
  const bp = make('bp', 'Cleanser', ['benzoyl peroxide']);
  assert.equal(checkPair(bp, make('ad', 'Serum', ['adapalene'])).notes.length, 0);
  assert.equal(checkPair(bp, make('tr', 'Serum', ['tretinoin'])).notes.length, 1);
});

test('water under silicone: a pilling tip, but only when both lists are known and both stay on', () => {
  const water = make('w', 'Serum', [], ['Water', 'Glycerin']);
  const sil = make('s', 'Primer', [], ['Dimethicone', 'Cyclopentasiloxane']);
  assert.ok(checkPair(water, sil).notes.some((n) => n.text.includes('can pill')));
  assert.equal(checkPair(water, make('w2', 'Moisturizer', [], ['Aqua', 'Glycerin'])).notes.length, 0, 'same base: fine');
  const unknown = checkPair(water, make('u', 'Moisturizer'));
  assert.equal(unknown.notes.length, 0, 'never guesses');
  assert.deepEqual(unknown.missingList, ['u'], 'says which list is missing');
  assert.deepEqual(checkPair(make('c', 'Cleanser'), sil).missingList, [], 'rinse-off products are not checked for layering');
});

// ---- how it fits ----

const ITEMS = [make('clean', 'Cleanser'), make('moist', 'Moisturizer', ['ceramides', 'niacinamide', 'hyaluronic acid']), make('spf', 'Sunscreen')];
const SHELF: Shelf = {
  clean: { status: 'using', routine: ['morning', 'evening'] },
  moist: { status: 'using', routine: ['morning', 'evening'] },
  spf: { status: 'using', routine: ['morning'] },
};

test('a serum goes after the cleanser and before the moisturizer', () => {
  const serum = make('serum', 'Serum');
  const fit = fitFor(serum, [...ITEMS, serum], SHELF)!;
  const am = fit.routines.find((r) => r.routine === 'morning')!;
  assert.equal(am.position, 2);
  assert.equal(am.total, 4);
  assert.equal(am.after?.id, 'clean');
  assert.equal(am.before?.id, 'moist');
  assert.equal(fit.inRoutine, false);
});

test('a second moisturizer: same job, or little new when key ingredients overlap', () => {
  const similar = make('m2', 'Moisturizer', ['ceramides', 'niacinamide', 'squalane']);
  const different = make('m3', 'Moisturizer', ['peptides', 'squalane']);
  const r1 = fitFor(similar, [...ITEMS, similar], SHELF)!.routines[0];
  assert.equal(r1.overlaps[0].verdict, 'little-new');
  assert.deepEqual(r1.overlaps[0].shared, ['ceramides', 'niacinamide']);
  assert.equal(fitFor(different, [...ITEMS, different], SHELF)!.routines[0].overlaps[0].verdict, 'same-job');
});

test('suggested times: sunscreen in the morning, retinoids at night, a set time wins', () => {
  assert.deepEqual(suggestedRoutines(make('s', 'Sunscreen'), {}), ['morning']);
  assert.deepEqual(suggestedRoutines(make('r', 'Serum', ['retinol']), {}), ['evening']);
  assert.deepEqual(suggestedRoutines(make('m', 'Moisturizer'), {}), ['morning', 'evening']);
  assert.deepEqual(suggestedRoutines(make('m', 'Moisturizer'), { m: { status: 'using', routine: ['evening'] } }), ['evening']);
});

test('suggested times: a product named PM or AM goes where its name says', () => {
  assert.deepEqual(suggestedRoutines({ ...make('pm', 'Moisturizer'), name: 'PM Facial Moisturizing Lotion' }, {}), ['evening']);
  assert.deepEqual(suggestedRoutines({ ...make('am', 'Moisturizer'), name: 'AM Facial Moisturizing Lotion' }, {}), ['morning']);
  assert.deepEqual(suggestedRoutines({ ...make('x', 'Moisturizer'), name: 'Camellia Cream' }, {}), ['morning', 'evening'], '"am" inside a word does not count');
});

test('no routine yet: nothing to fit against', () => {
  assert.equal(fitFor(make('x', 'Serum'), ITEMS, {}), null);
});

test('missing ingredient lists are reported, not guessed', () => {
  const serum = make('serum', 'Serum');
  const fit = fitFor(serum, [...ITEMS, serum], SHELF)!;
  assert.ok(fit.missingList.includes('serum'));
  assert.ok(fit.missingList.includes('moist'));
  assert.ok(!fit.missingList.includes('clean'), 'cleansers rinse off');
});
