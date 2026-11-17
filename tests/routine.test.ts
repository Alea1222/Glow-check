// Tests for My Routine (lib/routine.ts) and the new shelf details (how much is left, price watch).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dayKey,
  recentDays,
  routineSteps,
  routineTips,
  sanitizeLog,
  stepOf,
  streak,
  toggleCheck,
  unscheduled,
  type RoutineLog,
} from '../lib/routine';
import { DEFAULT_ENTRY, isLow, priceChange, sanitizeShelf, withLeft, withRoutineChoice, withStatus, withWatch, type Shelf } from '../lib/shelf';

const ITEMS = [
  { id: 'moist', category: 'Moisturizer' },
  { id: 'clean', category: 'Cleanser' },
  { id: 'spf', category: 'Sunscreen' },
  { id: 'serum', category: 'Serum' },
  { id: 'wish', category: 'Moisturizer' },
];
const using = (routine: ('morning' | 'evening')[]) => ({ status: 'using' as const, routine });

test('steps follow the usual order: cleanse, treat, moisturize, sunscreen', () => {
  const shelf: Shelf = { moist: using(['morning']), clean: using(['morning']), spf: using(['morning']), serum: using(['morning']) };
  assert.deepEqual(
    routineSteps(ITEMS, shelf, 'morning').map((s) => s.step.label),
    ['Cleanse', 'Treat', 'Moisturize', 'Sunscreen'],
  );
});

test('only "using" products with that routine appear', () => {
  const shelf: Shelf = { moist: using(['evening']), clean: { status: 'owned', routine: [] }, wish: DEFAULT_ENTRY };
  assert.deepEqual(routineSteps(ITEMS, shelf, 'morning'), []);
  assert.deepEqual(routineSteps(ITEMS, shelf, 'evening').map((s) => s.item.id), ['moist']);
});

test('using products without a time are listed as not in a routine yet', () => {
  const shelf: Shelf = { moist: using([]), clean: using(['morning']) };
  assert.deepEqual(unscheduled(ITEMS, shelf).map((i) => i.id), ['moist']);
});

test('unknown categories go last as their own step', () => {
  assert.equal(stepOf('Shampoo').key, 'other');
  assert.ok(stepOf('Shampoo').order > stepOf('Sunscreen').order);
});

test('tips: missing morning sunscreen, sunscreen at night, doubled steps', () => {
  const two = [{ step: stepOf('Moisturizer') }, { step: stepOf('Moisturizer') }];
  const am = routineTips(two, 'morning').map((t) => t.text);
  assert.ok(am.some((t) => t.includes('No sunscreen')));
  assert.equal(am.filter((t) => t.includes('Two or more moisturize')).length, 1);
  assert.ok(routineTips([{ step: stepOf('Sunscreen') }], 'evening').some((t) => t.text.includes('only needed during the day')));
  assert.deepEqual(routineTips([], 'morning'), [], 'an empty routine has no tips');
  assert.deepEqual(routineTips([{ step: stepOf('Sunscreen') }], 'morning'), []);
});

test('a routine is done when every product is checked, and undone if one is unchecked', () => {
  const day = '2026-11-17';
  let log: RoutineLog = {};
  log = toggleCheck(log, day, 'morning', 'a', ['a', 'b']);
  assert.deepEqual(log[day].done, []);
  log = toggleCheck(log, day, 'morning', 'b', ['a', 'b']);
  assert.deepEqual(log[day].done, ['morning']);
  log = toggleCheck(log, day, 'morning', 'a', ['a', 'b']);
  assert.deepEqual(log[day].done, []);
});

test('streak counts days in a row and is not lost before today is done', () => {
  const done = { morning: [], evening: [], done: ['morning' as const] };
  const log: RoutineLog = { '2026-11-14': done, '2026-11-15': done, '2026-11-16': done };
  assert.equal(streak(log, '2026-11-17'), 3, 'today not done yet: still 3');
  assert.equal(streak({ ...log, '2026-11-17': done }, '2026-11-17'), 4);
  assert.equal(streak({ '2026-11-15': done }, '2026-11-17'), 0, 'a missed day breaks it');
  assert.equal(streak({ '2026-10-31': done, '2026-11-01': done }, '2026-11-01'), 2, 'works across months');
});

test('recent days: 7 days ending today, oldest first', () => {
  const days = recentDays({}, '2026-11-03');
  assert.equal(days.length, 7);
  assert.equal(days[0].key, '2026-10-28');
  assert.equal(days[6].key, '2026-11-03');
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('stored logs are cleaned up and trimmed to 60 days', () => {
  const clean = sanitizeLog(
    { '2026-11-16': { morning: ['a', 3], done: ['morning', 'noon'] }, '2025-01-01': { done: ['morning'] }, junk: {}, '2026-12-01': { done: [] } },
    '2026-11-17',
  );
  assert.deepEqual(clean, { '2026-11-16': { morning: ['a'], evening: [], done: ['morning'] } });
  assert.deepEqual(sanitizeLog('oops', '2026-11-17'), {});
});

test('how much is left: only for products you have, and low under 20%', () => {
  const owned = withStatus(DEFAULT_ENTRY, 'owned');
  assert.equal(withLeft(DEFAULT_ENTRY, 10).left, undefined, 'wishlist items have no amount');
  assert.equal(withLeft(owned, 140).left, 100);
  assert.equal(isLow(withLeft(owned, 19)), true);
  assert.equal(isLow(withLeft(owned, 20)), false);
  assert.equal(isLow(owned), false, 'unknown amount is never low');
  assert.equal(withRoutineChoice(withLeft(owned, 40), 'morning').left, 40, 'starting to use it keeps the amount');
  assert.equal(withStatus(withLeft(owned, 40), 'later').left, undefined, 'moving to the wishlist clears it');
});

test('price watch: wishlist only, and shows the change since watching', () => {
  const watched = withWatch(DEFAULT_ENTRY, 74);
  assert.equal(watched.watchFrom, 74);
  assert.equal(priceChange(watched, 69.5), -4.5);
  assert.equal(priceChange(DEFAULT_ENTRY, 69.5), null);
  assert.equal(withWatch(watched, null).watchFrom, undefined);
  assert.equal(withWatch(withStatus(DEFAULT_ENTRY, 'owned'), 74).watchFrom, undefined);
  assert.equal(withStatus(watched, 'owned').watchFrom, undefined, 'buying it ends the watch');
});

test('stored shelf keeps valid amounts and watches, drops bad ones', () => {
  const clean = sanitizeShelf(
    { a: { status: 'owned', routine: [], left: 33.6 }, b: { status: 'later', routine: [], watchFrom: 20 }, c: { status: 'owned', left: 'lots', watchFrom: 5 } },
    ['a', 'b', 'c'],
  );
  assert.deepEqual(clean, {
    a: { status: 'owned', routine: [], left: 34 },
    b: { status: 'later', routine: [], watchFrom: 20 },
    c: { status: 'owned', routine: [] },
  });
});
