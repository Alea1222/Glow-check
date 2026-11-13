// The Glow Score, the personal match and cheaper alternatives ("dupes").
// This is the single source of truth: the "How we score" page explains
// exactly these numbers, so change both together.

import { BUDGET_CAP, SHADES } from './constants';
import type { Product, Profile } from './types';

export const WEIGHTS = { expert: 0.4, users: 0.4, price: 0.2 } as const;

export type ScoreParts = {
  score: number; // 0–100
  expertPct: number | null; // null = expert rating pending
  userPct: number;
  pricePct: number;
  expertPending: boolean;
};

export function lowestPrice(p: Product) {
  const sorted = [...p.prices].sort((a, b) => a.price - b.price);
  return sorted[0] ?? { store: '—', price: 0, url: '' };
}

/** Price score: the cheapest product in a category gets 100, the most expensive 40. */
export function pricePercent(p: Product, all: Product[]): number {
  const same = all.filter((x) => x.category === p.category).map((x) => lowestPrice(x).price);
  const lo = Math.min(...same);
  const hi = Math.max(...same);
  const price = lowestPrice(p).price;
  if (hi === lo) return 100;
  return Math.round(100 - ((price - lo) / (hi - lo)) * 60);
}

export function glowScore(p: Product, all: Product[]): ScoreParts {
  const userPct = Math.round((p.ratingClean / 5) * 100); // sponsored reviews never count
  const pricePct = pricePercent(p, all);
  if (p.expertRating === null || p.expertRating === undefined) {
    // No numeric expert rating yet: never invent one. Reweight the other two
    // parts in the same 40:20 ratio (users 2/3, price 1/3).
    const w = WEIGHTS.users + WEIGHTS.price;
    const score = Math.round((userPct * WEIGHTS.users + pricePct * WEIGHTS.price) / w);
    return { score, expertPct: null, userPct, pricePct, expertPending: true };
  }
  const expertPct = Math.round(p.expertRating * 10);
  const score = Math.round(expertPct * WEIGHTS.expert + userPct * WEIGHTS.users + pricePct * WEIGHTS.price);
  return { score, expertPct, userPct, pricePct, expertPending: false };
}

export type Reason = { text: string; good: boolean };

export type Match = { match: number; reasons: Reason[]; firstWarning: string | null };

/** Personal match. Only uses the private profile; never changes the public score. */
export function matchFor(p: Product, me: Profile): Match {
  const reasons: Reason[] = [];
  const good = (text: string) => reasons.push({ text, good: true });
  const warn = (text: string) => reasons.push({ text, good: false });
  const price = lowestPrice(p).price;
  const cap = BUDGET_CAP[me.budget] ?? Number.POSITIVE_INFINITY;
  const noFragrance = me.avoid.includes('Fragrance') || me.scents.includes('Unscented');
  const shadeName = SHADES[me.shade]?.label ?? 'your shade';

  if (p.fragrance && noFragrance) warn('Contains added fragrance, which you want to avoid');
  else if (!p.fragrance && noFragrance) good('Fragrance-free, like you prefer');
  if (p.essentialOils && me.avoid.includes('Essential oils')) warn('Contains an essential oil, which you want to avoid');

  if (p.skinTypes.includes(me.skin)) good(`Rated well by people with ${me.skin.toLowerCase()} skin`);
  else warn(`Mostly loved by ${p.skinTypes.join(' & ').toLowerCase()} skin, not ${me.skin.toLowerCase()}`);

  const dryish = me.midday === 'Tight' || me.midday === 'A bit dry';
  const shiny = me.midday === 'A bit shiny' || me.midday === 'Very shiny';
  const light = /gel|matte|fluid|light/i.test(p.texture);
  if (dryish && light && p.category !== 'Concealer') warn(`May not be hydrating enough for skin that feels ${me.midday.toLowerCase()}`);
  if (shiny && /rich/i.test(p.texture)) warn('May feel heavy on skin that gets shiny');
  if (shiny && light) good(`${p.texture} suits skin that gets shiny`);

  if (p.whiteCast && me.shade >= 6) warn(`May leave a white cast on ${shadeName}`);
  else if (p.whiteCast) good(`Little white cast reported on ${shadeName}`);

  if (p.shadeMax !== null) {
    if (me.shade <= p.shadeMax) good(`Comes in your shade (${shadeName})`);
    else warn(`Shade range stops before ${shadeName}`);
  }

  if (price <= cap) good(`Within your ${me.budget} budget`);
  else warn(`$${(price - cap).toFixed(2)} over your budget`);

  const g = reasons.filter((r) => r.good).length;
  const w = reasons.length - g;
  const match = Math.max(20, Math.min(98, 64 + g * 6 - w * 13));
  reasons.sort((a, b) => Number(a.good) - Number(b.good)); // warnings first
  return { match, reasons, firstWarning: reasons.find((r) => !r.good)?.text ?? null };
}

export type Dupe = { product: Product; shared: string; save: number; score: number };

/** Cheaper products in the same category that share a key ingredient and score nearly as well. */
const activesOf = (p: Product) => (p.actives && p.actives.length ? p.actives : p.keyIngredients.map((k) => k.name.toLowerCase()));

export function dupesFor(p: Product, all: Product[], limit = 2): Dupe[] {
  const mine = new Set(activesOf(p));
  const myPrice = lowestPrice(p).price;
  const myScore = glowScore(p, all).score;
  return all
    .filter((d) => d.category === p.category && d.id !== p.id)
    .map((d) => ({ d, shared: activesOf(d).find((a) => mine.has(a)), price: lowestPrice(d).price, score: glowScore(d, all).score }))
    .filter((x) => x.shared && x.price < myPrice - 1 && x.score >= myScore - 8)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => ({ product: x.d, shared: x.shared as string, save: +(myPrice - x.price).toFixed(2), score: x.score }));
}
