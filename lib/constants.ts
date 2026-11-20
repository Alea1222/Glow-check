import { CONCERNS, FINISHES } from './concerns';
import type { Profile } from './types';

export const SHADES: { hex: string; label: string }[] = [
  { hex: '#F6E3D4', label: 'Fair 1' },
  { hex: '#EFD3BE', label: 'Fair 2' },
  { hex: '#E6C1A3', label: 'Light 3' },
  { hex: '#D9AC88', label: 'Light 4' },
  { hex: '#C9966F', label: 'Medium 5' },
  { hex: '#B27D57', label: 'Medium 6' },
  { hex: '#966444', label: 'Tan 7' },
  { hex: '#7A4E33', label: 'Deep 8' },
  { hex: '#5E3B26', label: 'Deep 9' },
  { hex: '#432A1B', label: 'Deep 10' },
];

export const BUDGET_CAP: Record<string, number> = {
  'Under $15': 15,
  '$15–30': 30,
  '$30–60': 60,
  Any: Number.POSITIVE_INFINITY,
};

export const CATEGORY_TREE: Record<string, { tint: string; subs: string[] }> = {
  Skincare: {
    tint: '#E3DDF3',
    subs: ['Moisturizer', 'Sunscreen', 'Serum', 'Cleanser', 'Toner', 'Eye cream', 'Exfoliant', 'Face mask', 'Lip balm'],
  },
  Makeup: {
    tint: '#FBE9F0',
    subs: ['Concealer', 'Foundation', 'Mascara', 'Blush', 'Bronzer', 'Lip', 'Eyeshadow', 'Brows', 'Primer', 'Setting spray', 'Highlighter', 'Eyeliner'],
  },
  Hair: {
    tint: '#DDEFE3',
    subs: ['Shampoo', 'Conditioner', 'Leave-in', 'Hair mask', 'Hair oil', 'Heat protectant', 'Styling', 'Dry shampoo', 'Scalp care'],
  },
  Body: {
    tint: '#F1EFD8',
    subs: ['Body lotion', 'Body wash', 'Deodorant', 'Body oil', 'Hand cream', 'Self-tan'],
  },
};

export function groupOf(category: string): string {
  return Object.keys(CATEGORY_TREE).find((g) => CATEGORY_TREE[g].subs.includes(category)) ?? 'Skincare';
}

export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

/** "skincare" → "Skincare": the big groups have pages too (every product in the group). */
export function groupFromSlug(slug: string): string | null {
  return Object.keys(CATEGORY_TREE).find((g) => slugify(g) === slug) ?? null;
}

export function categoryFromSlug(slug: string): string | null {
  for (const g of Object.values(CATEGORY_TREE)) {
    const hit = g.subs.find((c) => slugify(c) === slug);
    if (hit) return hit;
  }
  return null;
}

export const DEFAULT_PROFILE: Profile = {
  displayName: '',
  skin: 'Combination',
  midday: 'Comfy',
  shade: 4,
  undertone: 'Neutral',
  scents: [],
  avoid: [],
  budget: '$15–30',
  hideSponsored: true,
  onboarded: false,
  concerns: [],
  climate: '',
  finishes: [],
};

// Quiz definition — the order here is the order of the onboarding steps.
// Steps marked `optional` can be skipped.
export type QuizStep = { optional?: boolean } & (
  | { key: 'skin' | 'midday' | 'budget' | 'climate'; kind: 'single'; title: string; sub: string; options: [string, string][] }
  | { key: 'scents' | 'avoid' | 'concerns' | 'finishes'; kind: 'multi'; title: string; sub: string; options: string[] }
  | { key: 'shade'; kind: 'shade'; title: string; sub: string }
);

export const QUIZ: QuizStep[] = [
  {
    key: 'skin', kind: 'single', title: 'What’s your skin type?', sub: 'Pick the one that sounds most like you.',
    options: [['Oily', 'Shiny all over, bigger pores'], ['Dry', 'Feels tight, can flake'], ['Combination', 'Oily T-zone, drier cheeks'], ['Normal', 'Rarely oily or dry'], ['Sensitive', 'Stings, reddens or reacts easily']],
  },
  {
    key: 'midday', kind: 'single', title: 'How does your skin feel by midday?', sub: 'This tells us how much hydration you need.',
    options: [['Tight', 'Needs rich moisture'], ['A bit dry', 'Needs a little extra'], ['Comfy', 'Just right'], ['A bit shiny', 'Light textures work best'], ['Very shiny', 'Oil-free and mattifying']],
  },
  { key: 'shade', kind: 'shade', title: 'What’s your shade?', sub: 'Your best guess is fine. We use it for concealer, foundation and sunscreen white cast.' },
  { key: 'scents', kind: 'multi', title: 'Which scents do you like?', sub: 'Pick any. Choose “Unscented” to skip fragrance.', options: ['Unscented', 'Floral', 'Citrus', 'Fresh', 'Vanilla', 'Woody', 'Fruity'] },
  { key: 'avoid', kind: 'multi', title: 'Anything you want to avoid?', sub: 'We’ll warn you about products that contain these.', options: ['Fragrance', 'Alcohol', 'Essential oils', 'Sulfates', 'Silicones', 'Parabens'] },
  {
    key: 'budget', kind: 'single', title: 'What’s your budget per product?', sub: 'We’ll flag anything over it, but still show it.',
    options: [['Under $15', 'Drugstore picks'], ['$15–30', 'Mid-range'], ['$30–60', 'Premium'], ['Any', 'Show me everything']],
  },
  {
    key: 'concerns', kind: 'multi', optional: true, title: 'Any skin concerns?', sub: 'Optional. We’ll note products with ingredients sometimes used for these. That’s general guidance, not a promise that a product will work for you.',
    options: [...CONCERNS],
  },
  {
    key: 'climate', kind: 'single', optional: true, title: 'What’s your climate like?', sub: 'Optional. This has only a small effect on matches.',
    options: [['Humid', 'Warm and muggy most of the year'], ['Dry', 'Low humidity, or heated and air-conditioned rooms'], ['Cold', 'Long, cold or windy winters'], ['Mixed', 'Changes a lot with the seasons']],
  },
  {
    key: 'finishes', kind: 'multi', optional: true, title: 'Which finish do you like?', sub: 'Optional. Your choices here affect matches the most.',
    options: [...FINISHES],
  },
];

export const UNDERTONES = ['Cool', 'Neutral', 'Warm', 'Olive'];
