// Products that users add themselves (not in the Glow Check catalogue).
// Rules:
// - A custom product never receives a Glow Score, rating, review, price or ingredient
//   that the user did not type in. Missing information stays empty and is shown as "Not added yet".
// - Custom products never appear in Explore or any public catalogue list.
// - They are stored in this browser for now (see components/ProfileProvider.tsx).

import { CATEGORY_TREE } from '@/lib/constants';
import type { Product } from '@/lib/types';

export const CUSTOM_PREFIX = 'custom:';

/** Subcategories a user can pick. Anything else falls under "Other" in routines. */
export const CUSTOM_CATEGORIES: string[] = [...Object.values(CATEGORY_TREE).flatMap((g) => g.subs), 'Other'];

export type CustomInput = {
  brand: string;
  name: string;
  category: string;
  size?: string;
  ingredients?: string[]; // full list, in label order, only if the user typed one
};

export const isCustomProduct = (p: Pick<Product, 'id' | 'source'>) => p.source === 'user' || p.id.startsWith(CUSTOM_PREFIX);

export function newCustomId(): string {
  // The database only accepts hex characters in custom ids, so the fallback must use hex too.
  const hex = () => Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${hex()}-${hex()}-${hex()}-${hex()}`;
  return `${CUSTOM_PREFIX}${rnd}`;
}

/** Trims input and drops empty optional fields. Returns an error message, or null when valid. */
export function validateCustom(input: CustomInput): string | null {
  if (!input.brand.trim()) return 'Please add the brand.';
  if (!input.name.trim()) return 'Please add the product name.';
  if (!input.category.trim()) return 'Please choose a category.';
  return null;
}

/** A product made only from what the user typed. Everything else is empty, never guessed. */
export function makeCustomProduct(input: CustomInput, id: string = newCustomId()): Product {
  const ingredients = input.ingredients?.map((i) => i.trim()).filter(Boolean) ?? [];
  return {
    id,
    source: 'user',
    brand: input.brand.trim(),
    name: input.name.trim(),
    size: input.size?.trim() || undefined,
    category: input.category.trim(),
    texture: '',
    fragrance: false,
    skinTypes: [],
    actives: [],
    ingredients: ingredients.length > 0 ? ingredients : null,
    keyIngredients: [],
    shadeMax: null,
    whiteCast: false,
    imageUrl: null,
    love: '',
    complaint: '',
    expertRating: null,
    expertTake: '',
    ratingClean: null,
    ratingAll: null,
    reviewCount: null,
    siteCount: 0,
    howTo: [],
    prices: [],
    reviews: [],
    experts: [],
    videos: [],
    isSample: false,
  };
}

/** True only for a real price. Catalogue products without prices and custom products have none. */
export const hasPrice = (p: Pick<Product, 'prices'>) => p.prices.length > 0;

/** Lower-case, letters and digits only, so "Hydro-Boost 1.7oz" and "hydro boost" compare equal. */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Products that look like the same product: same brand and name (sizes and punctuation ignored). */
export function findDuplicates(input: CustomInput, products: Product[]): Product[] {
  const brand = norm(input.brand);
  const name = norm(input.name);
  if (!brand || !name) return [];
  return products.filter((p) => norm(p.brand) === brand && (norm(p.name) === name || norm(p.name).startsWith(name) || name.startsWith(norm(p.name))));
}

/** Placeholder for a saved product whose details can't be found any more, so it is never dropped silently. */
export function unavailableProduct(id: string): Product {
  return { ...makeCustomProduct({ brand: '', name: 'Product unavailable', category: '' }, id), source: undefined, unavailable: true };
}

/** Which details the user has not added yet, in plain words. */
export function missingDetails(p: Product): string[] {
  const out: string[] = [];
  if (!p.ingredients || p.ingredients.length === 0) out.push('ingredients');
  if (!p.size) out.push('size');
  if (!hasPrice(p)) out.push('price');
  return out;
}

/** Catalogue products followed by the user's own products. Explore only ever uses the catalogue. */
export function allProductsOf(catalog: Product[], custom: Product[]): Product[] {
  const byId = new Map<string, Product>();
  for (const p of [...catalog, ...custom]) if (!byId.has(p.id)) byId.set(p.id, p);
  return [...byId.values()];
}

/** The saved products, in the order they were saved. An id we can't find becomes a visible placeholder, never a silent gap. */
export function savedItemsOf(savedIds: string[], all: Product[]): Product[] {
  const byId = new Map(all.map((p) => [p.id, p]));
  return savedIds.map((id) => byId.get(id) ?? unavailableProduct(id));
}

/** Keeps only well-formed custom products from storage. */
export function sanitizeCustomList(raw: unknown): Product[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const v of raw) {
    if (!v || typeof v !== 'object') continue;
    const o = v as Partial<Product>;
    if (typeof o.id !== 'string' || !o.id.startsWith(CUSTOM_PREFIX) || seen.has(o.id)) continue;
    if (typeof o.brand !== 'string' || typeof o.name !== 'string' || typeof o.category !== 'string') continue;
    const ingredients = Array.isArray(o.ingredients) ? o.ingredients.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : null;
    seen.add(o.id);
    out.push({
      ...makeCustomProduct({ brand: o.brand, name: o.name, category: o.category, size: typeof o.size === 'string' ? o.size : undefined, ingredients: ingredients ?? undefined }, o.id),
    });
  }
  return out;
}
