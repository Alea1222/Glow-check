// The Glow Score, the personal match and cheaper alternatives ("dupes").
// This is the single source of truth: the "How we score" page explains
// exactly these numbers, so change both together.

import { CLIMATE_POINTS, CONCERN_POINTS, FINISH_POINTS, concernReason, textureFinish } from './concerns';
import { BUDGET_CAP, SHADES } from './constants';
import type { Product, Profile } from './types';

export const WEIGHTS = { expert: 0.4, users: 0.4, price: 0.2 } as const;

export type ScoreParts = {
  score: number | null; // 0–100; null = no product-specific user rating yet, so no score
  expertPct: number | null; // null = expert rating pending
  userPct: number | null; // null = user rating pending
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
  const pricePct = pricePercent(p, all);
  if (p.ratingClean === null) {
    // No rating that belongs to this product: a score from price alone would mislead. Never invent one.
    return { score: null, expertPct: p.expertRating == null ? null : Math.round(p.expertRating * 10), userPct: null, pricePct, expertPending: p.expertRating == null };
  }
  const userPct = Math.round((p.ratingClean / 5) * 100); // sponsored reviews never count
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

// Each reason moves the personal match. Most reasons use the default: +6 for a
// good one, -13 for a warning. Optional answers set their own amount in `points`
// (see lib/concerns.ts), so the size of each change is always visible.
export type Reason = { text: string; good: boolean; points?: number };

export type Match = { match: number; reasons: Reason[]; firstWarning: string | null };

/** Personal match. Only uses the private profile; never changes the public score. */
export function matchFor(p: Product, me: Profile): Match {
  const reasons: Reason[] = [];
  // Points are only stored for the optional answers. Other reasons use the default (+6 / -13).
  const good = (text: string, points?: number) => reasons.push({ text, good: true, ...(points === undefined ? {} : { points }) });
  const warn = (text: string, points?: number) => reasons.push({ text, good: false, ...(points === undefined ? {} : { points }) });
  const price = lowestPrice(p).price;
  const cap = BUDGET_CAP[me.budget] ?? Number.POSITIVE_INFINITY;
  const noFragrance = me.avoid.includes('Fragrance') || me.scents.includes('Unscented');
  const shadeName = SHADES[me.shade]?.label ?? 'your shade';

  if (p.fragrance && noFragrance) warn('Contains added fragrance, which you want to avoid');
  else if (!p.fragrance && noFragrance) good('Fragrance-free, like you prefer');
  if (p.essentialOils && me.avoid.includes('Essential oils')) warn('Contains an essential oil, which you want to avoid');

  // No skin types listed (the source doesn't say): no reason either way.
  if (p.skinTypes.length === 0) {
    /* nothing to say */
  } else if (p.skinTypes.includes(me.skin)) good(`Rated well by people with ${me.skin.toLowerCase()} skin`);
  else warn(`Mostly loved by ${p.skinTypes.join(' & ').toLowerCase()} skin, not ${me.skin.toLowerCase()}`);

  const dryish = me.midday === 'Tight' || me.midday === 'A bit dry';
  const shiny = me.midday === 'A bit shiny' || me.midday === 'Very shiny';
  const light = /gel|matte|fluid|light/i.test(p.texture);
  if (dryish && light && p.category !== 'Concealer') warn(`May not be hydrating enough for skin that feels ${me.midday.toLowerCase()}`);
  if (shiny && /rich/i.test(p.texture)) warn('May feel heavy on skin that gets shiny');
  if (shiny && light) good(`${p.texture} suits skin that gets shiny`);

  // whiteCast = a white cast was reported. Warn deeper shades; never claim "little cast" for lighter ones,
  // since nobody reported that.
  if (p.whiteCast && me.shade >= 6) warn(`May leave a white cast on ${shadeName}`);

  if (p.shadeMax !== null) {
    if (me.shade <= p.shadeMax) good(`Comes in your shade (${shadeName})`);
    else warn(`Shade range stops before ${shadeName}`);
  }

  if (price <= cap) good(`Within your ${me.budget} budget`);
  else warn(`$${(price - cap).toFixed(2)} over your budget`);

  // Optional answers. Each one only adds a reason when it was answered, so a
  // skipped question leaves the match exactly as it was.
  const concernText = concernReason(p, me.concerns ?? []);
  if (concernText) good(concernText, CONCERN_POINTS);

  const finish = textureFinish(p.texture);
  if (finish) {
    // Explicit finish preference: the strongest optional signal.
    const prefs = me.finishes ?? [];
    if (prefs.length > 0) {
      if (prefs.includes(finish)) good(`Matches a finish you chose (${finish.toLowerCase()})`, FINISH_POINTS);
      else warn(`Not one of your chosen finishes (${finish.toLowerCase()})`, -FINISH_POINTS);
    }
    // Climate: a small nudge in one direction only. Never a penalty.
    if (me.climate === 'Humid' && finish === 'Light') good('Some people in humid weather like light finishes', CLIMATE_POINTS);
    if ((me.climate === 'Dry' || me.climate === 'Cold') && finish === 'Rich') good(`Some people in ${me.climate.toLowerCase()} weather like richer finishes`, CLIMATE_POINTS);
  }

  // Sum of all reason points, then clamp to 20–98.
  const total = reasons.reduce((sum, r) => sum + (r.points ?? (r.good ? 6 : -13)), 0);
  const match = Math.max(20, Math.min(98, 64 + total));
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
  if (myScore === null) return []; // "scores nearly as well" can't be checked without a score
  return all
    .filter((d) => d.category === p.category && d.id !== p.id)
    .map((d) => ({ d, shared: activesOf(d).find((a) => mine.has(a)), price: lowestPrice(d).price, score: glowScore(d, all).score }))
    .filter((x): x is typeof x & { score: number } => x.score !== null && !!x.shared && x.price < myPrice - 1 && x.score >= myScore - 8)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => ({ product: x.d, shared: x.shared as string, save: +(myPrice - x.price).toFixed(2), score: x.score }));
}
