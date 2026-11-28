// Picks for the home page sections (HomeView). Pure functions only (tests/home.test.ts).
// Every section uses real catalogue data; a section with nothing to show is hidden.

import { suggestedRoutines, toFitProduct } from './fit';
import { dupesFor, glowScore, lowestPrice, matchFor, type Dupe } from './scoring';
import { routineSteps, type Step } from './routine';
import type { Routine, Shelf } from './shelf';
import type { Product, Profile } from './types';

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
    .filter((p) => p.prices.length > 0 && lowestPrice(p).price <= cap) // unpriced products are not "under" anything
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

/** The three basic steps of a starter routine, in the order they're used. */
export const STARTER_STEPS = [
  { category: 'Cleanser', label: 'Cleanse' },
  { category: 'Moisturizer', label: 'Moisturize' },
  { category: 'Sunscreen', label: 'Sunscreen' },
] as const;

export type StarterPick = { label: string; product: Product; match: number; routines: Routine[] };

/**
 * "Start a simple routine": the user's best match for each basic step, ready to add in one tap.
 * Only for people who aren't using anything yet, and only when we have all three steps.
 * Best match first; ties go to products that work morning and night (so neither routine is left
 * without the step), then the higher Glow Score, then the lower price.
 */
export function starterRoutine(products: Product[], profile: Profile, shelf: Shelf): StarterPick[] | null {
  if (Object.values(shelf).some((e) => e.status === 'using')) return null;
  const picks: StarterPick[] = [];
  for (const step of STARTER_STEPS) {
    const pool = products.filter((p) => p.category === step.category);
    if (pool.length === 0) return null;
    const ranked = pool
      .map((p) => ({ p, m: matchFor(p, profile).match, r: suggestedRoutines(toFitProduct(p), shelf), s: glowScore(p, pool).score ?? -1, price: p.prices.length > 0 ? lowestPrice(p).price : 1e9 }))
      .sort((a, b) => b.m - a.m || b.r.length - a.r.length || b.s - a.s || a.price - b.price);
    const best = ranked[0];
    picks.push({ label: step.label, product: best.p, match: best.m, routines: best.r });
  }
  return picks;
}
