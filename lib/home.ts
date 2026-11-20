// Picks for the home page sections (HomeView). Pure functions only (tests/home.test.ts).
// Every section uses real catalogue data; a section with nothing to show is hidden.

import { dupesFor, glowScore, lowestPrice, type Dupe } from './scoring';
import { routineSteps, type Step } from './routine';
import type { Routine, Shelf } from './shelf';
import type { Product } from './types';

/** "Spend less": the best cheaper pick for each pricier product, biggest saving first. One card per cheaper product. */
export function spendLess(products: Product[], limit = 6): { from: Product; dupe: Dupe }[] {
  const byCat = (c: string) => products.filter((p) => p.category === c);
  const seen = new Set<string>();
  return products
    .map((from) => ({ from, dupe: dupesFor(from, byCat(from.category), 1)[0] }))
    .filter((x): x is { from: Product; dupe: Dupe } => Boolean(x.dupe))
    .sort((a, b) => b.dupe.save - a.dupe.save)
    .filter((x) => (seen.has(x.dupe.product.id) ? false : (seen.add(x.dupe.product.id), true)))
    .slice(0, limit);
}

/** "Great under $15": products at or under the cap, best Glow Score first. */
export function underBudget(products: Product[], cap = 15, limit = 8): Product[] {
  const byCat = (c: string) => products.filter((p) => p.category === c);
  return products
    .filter((p) => lowestPrice(p).price <= cap)
    .map((p) => ({ p, score: glowScore(p, byCat(p.category)).score }))
    .filter((x): x is { p: Product; score: number } => x.score !== null) // no score yet: not a "best" pick
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p);
}

/** Products with at least one checked award, newest award first. */
export function awardWinners(products: Product[]): Product[] {
  const newest = (p: Product) => Math.max(0, ...(p.awards ?? []).map((a) => a.year));
  return products.filter((p) => (p.awards ?? []).length > 0).sort((a, b) => newest(b) - newest(a));
}

export type Gap = { routine: Routine; label: string; category: string; why: string; available: number };

// Steps most routines have, and why. Kept to widely given basics.
const BASICS: { routine: Routine; key: Step['key']; label: string; category: string; why: string }[] = [
  { routine: 'morning', key: 'protect', label: 'Sunscreen', category: 'Sunscreen', why: 'Dermatologists recommend it every morning.' },
  { routine: 'evening', key: 'cleanse', label: 'Cleanser', category: 'Cleanser', why: 'Washes off sunscreen and the day before bed.' },
  { routine: 'morning', key: 'moisturize', label: 'Moisturizer', category: 'Moisturizer', why: 'Keeps skin hydrated through the day.' },
  { routine: 'evening', key: 'moisturize', label: 'Moisturizer', category: 'Moisturizer', why: 'Helps skin recover overnight.' },
];

/**
 * "Fill your routine": basic steps missing from the user's routines, and how many products
 * we have for each. Only for users who have started a routine.
 */
export function routineGaps(products: Product[], saved: string[], shelf: Shelf): Gap[] {
  const items = saved.map((id) => products.find((p) => p.id === id)).filter(Boolean) as Product[];
  const steps = { morning: routineSteps(items, shelf, 'morning'), evening: routineSteps(items, shelf, 'evening') };
  if (steps.morning.length + steps.evening.length === 0) return [];
  return BASICS.filter((b) => !steps[b.routine].some((s) => s.step.key === b.key)).map((b) => ({
    routine: b.routine,
    label: b.label,
    category: b.category,
    why: b.why,
    available: products.filter((p) => p.category === b.category).length,
  }));
}
