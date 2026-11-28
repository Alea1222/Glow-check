// DEMO DATA. Every person, creator, ranking, collection and recommendation below is made up.
// They are not real accounts, real creators, or endorsements of any product.
// Product ids are exact catalogue ids (tests/social.test.ts checks they all exist).
// The six photographed products appear most often, but people don't all recommend the same things.

import type { SampleProfile } from '@/lib/social';

export const DEMO_LABEL = 'Demo profile · fictional';

export const SAMPLE_PROFILES: SampleProfile[] = [
  {
    username: 'maya_chen',
    displayName: 'Maya Chen',
    kind: 'friend',
    bio: 'Dry skin, winter routines, and a soft spot for a good cream.',
    skin: 'Dry',
    isPrivate: false,
    favourites: ['neutrogena-hydro-boost-water-gel', 'cerave-pm-facial-moisturizing-lotion', 'the-ordinary-nmf-ha', 'tatcha-the-water-cream'],
    rankings: [
      {
        category: 'Moisturizer',
        productIds: ['cerave-pm-facial-moisturizing-lotion', 'neutrogena-hydro-boost-water-gel', 'the-ordinary-nmf-ha', 'tatcha-the-water-cream'],
      },
      { category: 'Lip balm', productIds: ['laneige-lip-sleeping-mask'] },
    ],
    collections: [
      {
        title: 'Winter dry-skin kit',
        note: 'Demo note: what I reach for when the heating is on.',
        productIds: ['cerave-pm-facial-moisturizing-lotion', 'the-ordinary-nmf-ha', 'laneige-lip-sleeping-mask'],
      },
    ],
  },
  {
    username: 'olivia_park',
    displayName: 'Olivia Park',
    kind: 'friend',
    bio: 'Oily skin. Sunscreen first, everything else second. Private by choice.',
    skin: 'Oily',
    isPrivate: true,
    favourites: ['cerave-hydrating-mineral-sunscreen-spf-30-sheer-tint', 'la-roche-posay-anthelios-uv-air-spf-50', 'the-ordinary-niacinamide-10-zinc-1'],
    rankings: [
      {
        category: 'Sunscreen',
        productIds: ['cerave-hydrating-mineral-sunscreen-spf-30-sheer-tint', 'la-roche-posay-anthelios-uv-air-spf-50', 'tula-protect-glow-spf-30'],
      },
    ],
    collections: [
      {
        title: 'Oily-skin basics',
        note: 'Demo note: three steps, no fuss.',
        productIds: ['cerave-foaming-facial-cleanser', 'the-ordinary-niacinamide-10-zinc-1', 'paulas-choice-skin-perfecting-2-bha-liquid-exfoliant'],
      },
    ],
  },
  {
    username: 'chloe_bennett',
    displayName: 'Chloe Bennett',
    kind: 'friend',
    bio: 'Sensitive skin, so I read every label twice and keep it simple.',
    skin: 'Sensitive',
    isPrivate: false,
    favourites: ['cerave-hydrating-facial-cleanser', 'vanicream-daily-facial-moisturizer', 'vanicream-gentle-facial-cleanser'],
    rankings: [
      {
        category: 'Cleanser',
        productIds: ['cerave-hydrating-facial-cleanser', 'cerave-foaming-facial-cleanser', 'la-roche-posay-toleriane-hydrating-gentle-cleanser'],
      },
    ],
    collections: [
      {
        title: 'Sensitive-skin starter',
        note: 'Demo note: fragrance-free where I could find it.',
        productIds: ['cerave-hydrating-facial-cleanser', 'vanicream-daily-facial-moisturizer', 'vanicream-gentle-facial-cleanser'],
      },
    ],
  },
  {
    username: 'jasmine_lee',
    displayName: 'Jasmine Lee',
    kind: 'creator',
    bio: 'Calm-skin routines, slow mornings, and honest notes on what actually worked.',
    skin: 'Sensitive',
    isPrivate: false,
    disclosure: 'gifted',
    favourites: ['cerave-pm-facial-moisturizing-lotion', 'the-ordinary-nmf-ha', 'biodance-bio-collagen-real-deep-mask'],
    rankings: [{ category: 'Face mask', productIds: ['biodance-bio-collagen-real-deep-mask'] }],
    collections: [
      {
        title: 'Calm-skin picks',
        note: 'Demo collection. Includes gifted products.',
        productIds: ['cerave-pm-facial-moisturizing-lotion', 'the-ordinary-nmf-ha', 'biodance-bio-collagen-real-deep-mask'],
      },
    ],
    recommendations: [
      { productId: 'cerave-pm-facial-moisturizing-lotion', note: 'A calm everyday moisturiser.', disclosure: 'gifted' },
      { productId: 'biodance-bio-collagen-real-deep-mask', note: 'A weekend mask.', disclosure: 'gifted' },
    ],
  },
  {
    username: 'sofia_rivera',
    displayName: 'Sofia Rivera',
    kind: 'creator',
    bio: 'Oily-skin basics, tested on a real bathroom shelf. Three steps, no fuss.',
    skin: 'Oily',
    isPrivate: false,
    disclosure: 'none',
    favourites: ['cerave-foaming-facial-cleanser', 'the-ordinary-niacinamide-10-zinc-1', 'the-ordinary-glycolic-acid-7-toner'],
    rankings: [{ category: 'Toner', productIds: ['the-ordinary-glycolic-acid-7-toner'] }],
    collections: [
      {
        title: 'Oily-skin basics',
        note: 'Demo collection. No sponsorship shown.',
        productIds: ['cerave-foaming-facial-cleanser', 'the-ordinary-niacinamide-10-zinc-1', 'the-ordinary-glycolic-acid-7-toner'],
      },
    ],
    recommendations: [
      { productId: 'cerave-foaming-facial-cleanser', note: 'A daily cleanser that doesn’t squeak.', disclosure: 'none' },
    ],
  },
];

/** Demo activity. Each item is a ranking, a collection or a shelf moment, and points only at catalogue ids. */
export type FeedItem = (
  | { kind: 'ranking'; username: string; text: string; productId: string; productIds: string[] }
  | { kind: 'collection'; username: string; text: string; productId: string; productIds: string[] }
  | { kind: 'shelf'; username: string; text: string; productId: string; productIds: string[] }
) & { title?: string };

/**
 * Endless demo activity: one post per ranking, collection and shelf moment of every demo profile.
 * It is labelled as demo activity on every post. It repeats after it runs out, so the order rotates.
 */
export function feedPool(): FeedItem[] {
  // One list per person, then taken in turn, so neighbouring posts come from different people.
  const lists: FeedItem[][] = SAMPLE_PROFILES.map((p) => feedOf(p));
  const out: FeedItem[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}

function feedOf(p: SampleProfile): FeedItem[] {
  const out: FeedItem[] = [];
  {
    for (const r of p.rankings) {
      if (r.productIds.length) out.push({ kind: 'ranking', username: p.username, text: `Demo: ranked their ${r.category}s`, productId: r.productIds[0], productIds: r.productIds });
    }
    for (const c of p.collections) {
      out.push({ kind: 'collection', username: p.username, text: 'Demo: a new collection', title: c.title, productId: c.productIds[0], productIds: c.productIds });
    }
    for (const id of p.favourites) {
      out.push({ kind: 'shelf', username: p.username, text: 'Demo: added to their shelf', productId: id, productIds: [id] });
    }
  }
  return out;
}

/** The same post again, with its products rotated, so repeats don't look identical. */
export function rotated(item: FeedItem, turn: number): FeedItem {
  if (turn === 0 || item.productIds.length < 2) return item;
  const k = turn % item.productIds.length;
  const ids = [...item.productIds.slice(k), ...item.productIds.slice(0, k)];
  return { ...item, productIds: ids, productId: ids[0] };
}

export const SAMPLE_FEED: FeedItem[] = [
  {
    kind: 'ranking',
    username: 'maya_chen',
    text: 'Demo: ranked her Moisturizers',
    productId: 'cerave-pm-facial-moisturizing-lotion',
    productIds: ['cerave-pm-facial-moisturizing-lotion', 'neutrogena-hydro-boost-water-gel', 'the-ordinary-nmf-ha'],
  },
  {
    kind: 'collection',
    username: 'jasmine_lee',
    text: 'Demo: a new collection, Calm-skin picks',
    productId: 'the-ordinary-nmf-ha',
    productIds: ['cerave-pm-facial-moisturizing-lotion', 'the-ordinary-nmf-ha', 'biodance-bio-collagen-real-deep-mask'],
  },
  {
    kind: 'shelf',
    username: 'olivia_park',
    text: 'Demo: moved an SPF 30 to Using',
    productId: 'cerave-hydrating-mineral-sunscreen-spf-30-sheer-tint',
    productIds: ['cerave-hydrating-mineral-sunscreen-spf-30-sheer-tint', 'la-roche-posay-anthelios-uv-air-spf-50'],
  },
  {
    kind: 'ranking',
    username: 'chloe_bennett',
    text: 'Demo: ranked her gentle cleansers',
    productId: 'cerave-hydrating-facial-cleanser',
    productIds: ['cerave-hydrating-facial-cleanser', 'cerave-foaming-facial-cleanser', 'la-roche-posay-toleriane-hydrating-gentle-cleanser'],
  },
];

export function sampleProfile(username: string): SampleProfile | null {
  return SAMPLE_PROFILES.find((p) => p.username === username) ?? null;
}
