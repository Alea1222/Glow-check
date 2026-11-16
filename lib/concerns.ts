// Optional quiz answers that shape the personal match (never the Glow Score):
// skin concerns, climate and preferred finish.
//
// The ingredient lists say which ingredients are sometimes used for each concern.
// They describe general use, not evidence that a product will work for a given
// person. Every reason says "sometimes used" or "some people", never "works for".
//
// Points are how much each optional answer moves the personal match. Explicit
// choices weigh more than the ingredient guess, and climate is the smallest.

import type { Product } from './types';

export const FINISH_POINTS = 8; // a finish the user chose
export const CONCERN_POINTS = 4; // an ingredient sometimes used for a concern
export const CLIMATE_POINTS = 2; // a small, one-way nudge; never a penalty

export const CONCERNS = ['Breakouts', 'Dryness', 'Sensitivity', 'Dullness', 'Redness', 'Uneven tone'] as const;
export type Concern = (typeof CONCERNS)[number];

export const CLIMATES = ['Humid', 'Dry', 'Cold', 'Mixed'] as const;
export type Climate = (typeof CLIMATES)[number];

export const FINISHES = ['Light', 'Creamy', 'Rich'] as const;
export type Finish = (typeof FINISHES)[number];

// Ingredient names are lowercase, matching product.actives in data/seed.json.
const INGREDIENTS_FOR: Record<Exclude<Concern, 'Sensitivity'>, string[]> = {
  Breakouts: ['salicylic acid', 'benzoyl peroxide', 'niacinamide', 'azelaic acid'],
  Dryness: ['ceramides', 'hyaluronic acid', 'glycerin', 'squalane', 'shea butter', 'urea', 'colloidal oatmeal'],
  Dullness: ['vitamin c', 'ascorbic acid', 'niacinamide', 'glycolic acid', 'lactic acid'],
  Redness: ['niacinamide', 'centella asiatica', 'thermal water', 'colloidal oatmeal', 'azelaic acid'],
  'Uneven tone': ['niacinamide', 'vitamin c', 'ascorbic acid', 'azelaic acid', 'tranexamic acid'],
};

/**
 * Which of the user's concerns this product has an ingredient for, with cautious wording.
 * Returns null when nothing matches. A non-match is never a penalty.
 * Only one reason is shown, so several concerns can't stack into a large boost.
 */
export function concernReason(p: Product, concerns: string[]): string | null {
  const names = new Set((p.actives ?? []).map((a) => a.toLowerCase()));
  for (const c of concerns) {
    if (c === 'Sensitivity') {
      if (!p.fragrance && !p.essentialOils) return 'Fragrance-free, which some people with sensitive skin prefer';
      continue;
    }
    const list = INGREDIENTS_FOR[c as Exclude<Concern, 'Sensitivity'>];
    const found = list?.find((i) => names.has(i));
    if (found) return `Contains ${found}, sometimes used for ${c.toLowerCase()}`;
  }
  return null;
}

/** Sorts a product's texture into Light, Creamy or Rich. Null if unclear. */
export function textureFinish(texture: string): Finish | null {
  if (/rich|butter|balm|oil/i.test(texture)) return 'Rich';
  if (/light|gel|lotion|fluid|matte/i.test(texture)) return 'Light';
  if (/cream|silky/i.test(texture)) return 'Creamy';
  return null;
}
