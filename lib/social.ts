// Social features for the local demo: sample profiles, follows, search and rankings.
//
// Kept apart from the real account data on purpose:
//   - Sample profiles are fictional and live in app/community/sampleData.ts.
//   - Follows, rankings and your own username/bio are stored only in this browser,
//     under their own key (glowcheck:social:v1). They never touch the profile, shelf or
//     sync data that the account uses.
//   - Sample profiles only ever point at catalogue products (by exact id), never at
//     anything a user added by hand.

import type { Product } from './types';

export const SOCIAL_KEY = 'glowcheck:social:v1';

export type Disclosure = 'none' | 'gifted' | 'sponsored' | 'affiliate';

export const DISCLOSURE_LABEL: Record<Disclosure, string> = {
  none: 'No sponsorship shown',
  gifted: 'Includes gifted products',
  sponsored: 'Includes sponsored products',
  affiliate: 'Includes affiliate links',
};

export type SampleProfile = {
  username: string;
  displayName: string;
  kind: 'friend' | 'creator';
  bio: string;
  skin: string;
  isPrivate: boolean;
  /** Exact catalogue product ids. */
  favourites: string[];
  /** One ranked list per category. Best first. */
  rankings: { category: string; productIds: string[] }[];
  collections: { title: string; note: string; productIds: string[] }[];
  /** Creators only: each recommendation says what kind of relationship lies behind it. */
  recommendations?: { productId: string; note: string; disclosure: Disclosure }[];
  disclosure?: Disclosure;
};

export type SocialState = {
  /** Usernames the user follows (sample profiles). */
  follows: string[];
  /** Usernames whose private profile the user has asked to follow. */
  requested: string[];
  /** The user's own rankings, by category. Best first. Product ids from their shelf. */
  rankings: Record<string, string[]>;
  /** The user's own username and bio, for their Community page. Local only. */
  me: { username: string; bio: string };
};

export const EMPTY_SOCIAL: SocialState = { follows: [], requested: [], rankings: {}, me: { username: '', bio: '' } };

const USERNAME = /^[a-z0-9_]{3,24}$/;

/** Usernames: 3–24 characters, lower-case letters, digits and underscores. */
export function validUsername(s: string): boolean {
  return USERNAME.test(s);
}

/** Cleans a value read from storage. Anything unexpected becomes the empty default. */
export function sanitizeSocial(raw: unknown): SocialState {
  if (!raw || typeof raw !== 'object') return EMPTY_SOCIAL;
  const r = raw as Record<string, unknown>;
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const rankings: Record<string, string[]> = {};
  if (r.rankings && typeof r.rankings === 'object') {
    for (const [cat, ids] of Object.entries(r.rankings as Record<string, unknown>)) {
      const clean = [...new Set(strings(ids))];
      if (clean.length > 0) rankings[cat] = clean;
    }
  }
  const me = r.me && typeof r.me === 'object' ? (r.me as Record<string, unknown>) : {};
  return {
    follows: [...new Set(strings(r.follows))],
    requested: [...new Set(strings(r.requested))],
    rankings,
    me: {
      username: typeof me.username === 'string' && validUsername(me.username) ? me.username : '',
      bio: typeof me.bio === 'string' ? me.bio.slice(0, 160) : '',
    },
  };
}

export function readSocial(storage: Pick<Storage, 'getItem'> | undefined): SocialState {
  try {
    const text = storage?.getItem(SOCIAL_KEY);
    return text ? sanitizeSocial(JSON.parse(text)) : EMPTY_SOCIAL;
  } catch {
    return EMPTY_SOCIAL;
  }
}

export function writeSocial(storage: Pick<Storage, 'setItem'> | undefined, state: SocialState): void {
  try {
    storage?.setItem(SOCIAL_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the demo keeps working for this visit.
  }
}

/** Follow state for one sample profile. Private profiles need the request to be accepted. */
export type FollowStatus = 'none' | 'requested' | 'following';

export function followStatus(state: SocialState, profile: SampleProfile): FollowStatus {
  if (state.follows.includes(profile.username)) return 'following';
  if (state.requested.includes(profile.username)) return 'requested';
  return 'none';
}

/** Public profiles are followed at once. Private ones only get a request. */
export function requestFollow(state: SocialState, profile: SampleProfile): SocialState {
  if (followStatus(state, profile) !== 'none') return state;
  return profile.isPrivate
    ? { ...state, requested: [...state.requested, profile.username] }
    : { ...state, follows: [...state.follows, profile.username] };
}

export function unfollow(state: SocialState, profile: SampleProfile): SocialState {
  return {
    ...state,
    follows: state.follows.filter((u) => u !== profile.username),
    requested: state.requested.filter((u) => u !== profile.username),
  };
}

/** Demo only: stands in for the owner accepting a follow request. */
export function acceptRequest(state: SocialState, profile: SampleProfile): SocialState {
  if (!state.requested.includes(profile.username)) return state;
  return {
    ...state,
    requested: state.requested.filter((u) => u !== profile.username),
    follows: [...state.follows, profile.username],
  };
}

/** Whether the viewer can see a profile's shelf and lists right now. */
export function canSeeContent(state: SocialState, profile: SampleProfile): boolean {
  return !profile.isPrivate || followStatus(state, profile) === 'following';
}

/** Search for sample people by username, name and bio. An empty search returns everyone. */
export function searchProfiles(profiles: SampleProfile[], query: string, kind?: SampleProfile['kind']): SampleProfile[] {
  const q = query.trim().toLowerCase();
  return profiles.filter((p) => {
    if (kind && p.kind !== kind) return false;
    if (!q) return true;
    return [p.username, p.displayName, p.bio, p.skin].some((field) => field.toLowerCase().includes(q));
  });
}

/** Moves one item up or down a ranked list. Out-of-range moves change nothing. */
export function moveItem(ids: string[], index: number, direction: -1 | 1): string[] {
  const to = index + direction;
  if (index < 0 || index >= ids.length || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** The products from a ranking that still exist in the catalogue, in ranked order. */
export function rankedProducts(ids: string[], products: Product[]): Product[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return ids.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
}

/** Products a user can rank in a category: the ones they've saved there, in shelf order. */
export function rankableIn(category: string, savedIds: string[], products: Product[]): Product[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return savedIds.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p) && p!.category === category);
}

/** Adds a product to the end of a category's ranking, if it isn't there already. */
export function addToRanking(state: SocialState, category: string, productId: string): SocialState {
  const current = state.rankings[category] ?? [];
  if (current.includes(productId)) return state;
  return { ...state, rankings: { ...state.rankings, [category]: [...current, productId] } };
}

export function removeFromRanking(state: SocialState, category: string, productId: string): SocialState {
  const current = state.rankings[category] ?? [];
  const next = current.filter((id) => id !== productId);
  const rankings = { ...state.rankings };
  if (next.length > 0) rankings[category] = next;
  else delete rankings[category];
  return { ...state, rankings };
}

export function reorderRanking(state: SocialState, category: string, index: number, direction: -1 | 1): SocialState {
  const current = state.rankings[category] ?? [];
  const next = moveItem(current, index, direction);
  return next === current ? state : { ...state, rankings: { ...state.rankings, [category]: next } };
}

/** Ids a sample profile refers to that the live catalogue doesn't have yet (e.g. not reseeded). */
export function missingIds(profile: SampleProfile, products: Product[]): string[] {
  const known = new Set(products.map((p) => p.id));
  const all = [
    ...profile.favourites,
    ...profile.rankings.flatMap((r) => r.productIds),
    ...profile.collections.flatMap((c) => c.productIds),
    ...(profile.recommendations ?? []).map((r) => r.productId),
  ];
  return [...new Set(all)].filter((id) => !known.has(id));
}
