// Do two products work well together in the same routine?
// Two kinds of checks, both worded cautiously ("can", "may"), never as medical advice:
//   1. Layering: a water-based and a silicone-based product layered together can pill.
//      Needs each product's full ingredient list (or a `base` set by hand).
//   2. Actives: a few widely known combinations best used at different times
//      (retinoid + exfoliating acid, benzoyl peroxide + retinoid or vitamin C, two exfoliants).
// If we don't have the data for a check, we say so instead of guessing.
// Pure functions only (tests/pairing.test.ts).

import type { Product, ProductBase } from './types';

type P = Pick<Product, 'id' | 'name' | 'category' | 'actives' | 'keyIngredients' | 'ingredients' | 'base'>;

// ---- base: water, silicone or oil ----

const SILICONES = ['dimethicone', 'cyclopentasiloxane', 'cyclohexasiloxane', 'cyclomethicone', 'trisiloxane', 'phenyl trimethicone', 'methicone', 'siloxane', 'silsesquioxane'];
const WATERS = ['water', 'aqua', 'eau'];
const OILS = ['oil', 'squalane', 'caprylic/capric triglyceride', 'isononyl isononanoate', 'butter', 'ester', 'c12-15 alkyl benzoate', 'coco-caprylate'];

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const isSilicone = (i: string) => SILICONES.some((s) => norm(i).includes(s));
const isWater = (i: string) => WATERS.some((w) => norm(i) === w || norm(i).startsWith(`${w} `) || norm(i).startsWith(`${w}/`) || norm(i).startsWith(`${w} (`));
const isOil = (i: string) => OILS.some((o) => norm(i).includes(o));
/** A drug-facts active with its strength, e.g. "Zinc Oxide 10%" or "Avobenzone 3%". */
const isDrugActive = (i: string) => /\d(\.\d+)?\s*%\)?$/.test(i.trim());

/**
 * What the product is mostly made of, from its full ingredient list.
 * Ingredients are listed from most to least, so the first few tell us:
 *   - a silicone in the first 5 → silicone-based (this is what matters for pilling)
 *   - otherwise water first → water-based
 *   - otherwise an oil first → oil-based
 * Returns null when we don't have the full list (and no base was set by hand).
 */
export function baseOf(p: Pick<P, 'ingredients' | 'base'>): ProductBase | null {
  if (p.base) return p.base;
  if (!p.ingredients || p.ingredients.length === 0) return null;
  // Sunscreen labels list the active UV filters first, with their %, then the inactive ingredients.
  // The base is what the inactive part is mostly made of, so skip those leading actives.
  const firstInactive = p.ingredients.findIndex((i) => !isDrugActive(i));
  const list = firstInactive < 0 ? [] : p.ingredients.slice(firstInactive);
  if (list.length === 0) return null;
  if (list.slice(0, 5).some(isSilicone)) return 'silicone';
  if (isWater(list[0])) return 'water';
  if (isOil(list[0])) return 'oil';
  return null;
}

// Cleansers and masks are rinsed off, so they don't stay layered under other products.
const RINSE_OFF = ['Cleanser', 'Face mask', 'Body wash', 'Shampoo', 'Conditioner', 'Exfoliant'];
export const isLeaveOn = (p: Pick<P, 'category'>) => !RINSE_OFF.includes(p.category);

// ---- actives ----

type Group = 'retinoid' | 'acid' | 'bp' | 'vitc';

const GROUPS: Record<Group, string[]> = {
  retinoid: ['retinol', 'retinal', 'retinaldehyde', 'tretinoin', 'adapalene', 'tazarotene', 'retinyl', 'hydroxypinacolone retinoate'],
  acid: ['glycolic acid', 'lactic acid', 'mandelic acid', 'salicylic acid', 'aha', 'bha', 'malic acid', 'tartaric acid'],
  bp: ['benzoyl peroxide'],
  vitc: ['ascorbic acid', 'vitamin c', 'ascorbyl', 'ascorbate'],
};

/** Every ingredient name we know for a product: full list, key ingredients and actives. */
function namesOf(p: P): string[] {
  return [...(p.ingredients ?? []), ...(p.actives ?? []), ...p.keyIngredients.map((k) => k.name)].map(norm);
}

export function groupsOf(p: P): Set<Group> {
  const names = namesOf(p);
  const out = new Set<Group>();
  for (const [g, words] of Object.entries(GROUPS) as [Group, string[]][]) {
    if (names.some((n) => words.some((w) => n.includes(w)))) out.add(g);
  }
  return out;
}

/** True when the only retinoid is adapalene, which benzoyl peroxide doesn't break down. */
function onlyAdapalene(p: P): boolean {
  const ret = namesOf(p).filter((n) => GROUPS.retinoid.some((w) => n.includes(w)));
  return ret.length > 0 && ret.every((n) => n.includes('adapalene'));
}

// ---- checking a pair ----

export type PairNote = { kind: 'caution' | 'tip'; text: string };

export type PairResult = {
  notes: PairNote[];
  /** Products we couldn't check for layering because their full ingredient list isn't added yet. */
  missingList: string[];
};

/** Notes for using `a` and `b` in the same routine. */
export function checkPair(a: P, b: P): PairResult {
  const notes: PairNote[] = [];
  const missingList: string[] = [];
  const ga = groupsOf(a);
  const gb = groupsOf(b);
  const either = (g: Group, h: Group) => (ga.has(g) && gb.has(h)) || (ga.has(h) && gb.has(g));

  if (either('retinoid', 'acid')) {
    notes.push({ kind: 'caution', text: 'A retinoid and an exfoliating acid in the same routine can irritate skin. Many people use them on different nights.' });
  }
  if (either('bp', 'retinoid')) {
    const retinoidProduct = ga.has('retinoid') ? a : b;
    if (!onlyAdapalene(retinoidProduct)) {
      notes.push({ kind: 'caution', text: 'Benzoyl peroxide can make some retinoids, like tretinoin, work less well. Use them at different times of day.' });
    }
  }
  if (either('bp', 'vitc')) {
    notes.push({ kind: 'caution', text: 'Benzoyl peroxide can break down vitamin C. Use them at different times of day.' });
  }
  if (ga.has('acid') && gb.has('acid')) {
    notes.push({ kind: 'caution', text: 'Two exfoliating products in one routine can be too much for many people. Try using one at a time.' });
  }

  // Layering only matters for products that both stay on the skin.
  if (isLeaveOn(a) && isLeaveOn(b)) {
    const ba = baseOf(a);
    const bb = baseOf(b);
    if (ba === null) missingList.push(a.name);
    if (bb === null) missingList.push(b.name);
    if (ba && bb && ba !== bb && (ba === 'silicone' || bb === 'silicone')) {
      notes.push({
        kind: 'tip',
        text: `One is ${ba}-based and the other ${bb}-based. Layered, they can pill. Let the first one dry fully, or choose products with the same base.`,
      });
    }
  }
  return { notes, missingList };
}
