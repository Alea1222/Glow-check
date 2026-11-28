// "How this fits your routine" on a product page: where it would go, what it could
// replace, whether it adds much, and whether it works with what you already use.
// Built from the user's "Using now" products (lib/routine.ts) and the pairing checks (lib/pairing.ts).
// Pure functions only (tests/pairing.test.ts).

import { checkPair, groupsOf, type PairNote } from './pairing';
import { routineSteps, stepOf, type Step } from './routine';
import { entryFor, type Routine, type Shelf } from './shelf';
import type { Product } from './types';

export type FitProduct = Pick<Product, 'id' | 'name' | 'brand' | 'category' | 'actives' | 'keyIngredients' | 'ingredients' | 'base'>;
type P = FitProduct;

/** Just the fields the fit and pairing checks need, to keep the product page light. */
export const toFitProduct = (p: Product): FitProduct => ({
  id: p.id,
  name: p.name,
  brand: p.brand,
  category: p.category,
  actives: p.actives,
  keyIngredients: p.keyIngredients,
  ingredients: p.ingredients ?? null,
  base: p.base,
});

/** The ingredient names used to compare two products: actives if we have them, else key ingredients. */
const activesOf = (p: P) => (p.actives && p.actives.length ? p.actives : p.keyIngredients.map((k) => k.name)).map((a) => a.toLowerCase());

export type Overlap = {
  other: P;
  shared: string[];
  /** 'same-job': same step, little in common. 'little-new': same step and mostly the same key ingredients. */
  verdict: 'same-job' | 'little-new';
};

export type RoutineFit = {
  routine: Routine;
  step: Step;
  position: number; // 1-based, where it would go
  total: number; // steps in the routine with this product included
  after: P | null;
  before: P | null;
  overlaps: Overlap[];
  notes: (PairNote & { with: P })[];
};

export type Fit = {
  /** Already part of the routine (Using now with a time), or a suggestion. */
  inRoutine: boolean;
  routines: RoutineFit[];
  /** Product names whose full ingredient list isn't added yet, so layering couldn't be checked. */
  missingList: string[];
};

/**
 * Which routines a product belongs in. If the user already set a time, use that.
 * Otherwise: sunscreen is for the morning; a product named "PM" or "AM" goes where its name says;
 * retinoids are usually for the evening; anything else could go in either, so we show both.
 */
export function suggestedRoutines(p: P, shelf: Shelf): Routine[] {
  const e = entryFor(shelf, p.id);
  if (e.status === 'using' && e.routine.length > 0) return e.routine;
  if (stepOf(p.category).key === 'protect') return ['morning'];
  if (/\bPM\b/.test(p.name)) return ['evening'];
  if (/\bAM\b/.test(p.name)) return ['morning'];
  if (groupsOf(p).has('retinoid')) return ['evening'];
  return ['morning', 'evening'];
}

/**
 * How a product fits the user's current routines.
 * `items`: the user's saved products, in saved order. Returns null when nothing is in a routine yet.
 */
export function fitFor<T extends P>(product: T, items: T[], shelf: Shelf): Fit | null {
  const others = items.filter((i) => i.id !== product.id);
  const anyRoutine = (['morning', 'evening'] as const).some((r) => routineSteps(others, shelf, r).length > 0);
  if (!anyRoutine) return null;

  const e = entryFor(shelf, product.id);
  const inRoutine = e.status === 'using' && e.routine.length > 0;
  const missing = new Set<string>();
  const step = stepOf(product.category);

  const routines = suggestedRoutines(product, shelf).map((routine): RoutineFit => {
    const current = routineSteps(others, shelf, routine).map((s) => s.item);
    // Place it after everything in an earlier or the same step, like routineSteps does.
    const at = current.filter((c) => stepOf(c.category).order <= step.order).length;
    const overlaps: Overlap[] = current
      .filter((c) => stepOf(c.category).key === step.key && step.key !== 'other')
      .map((other) => {
        const mine = new Set(activesOf(product));
        const shared = activesOf(other).filter((a) => mine.has(a));
        return { other, shared, verdict: shared.length >= 2 ? 'little-new' : 'same-job' };
      });
    const notes = current.flatMap((c) => {
      const r = checkPair(product, c);
      r.missingList.forEach((m) => missing.add(m));
      return r.notes.map((n) => ({ ...n, with: c }));
    });
    return {
      routine,
      step,
      position: at + 1,
      total: current.length + 1,
      after: at > 0 ? current[at - 1] : null,
      before: current[at] ?? null,
      overlaps,
      notes,
    };
  });

  return { inRoutine, routines, missingList: Array.from(missing) };
}
