// Loads the product catalog — from Supabase when it's configured,
// otherwise from data/seed.json (demo mode).

import 'server-only';
import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import seed from '@/data/seed.json';
import { SUPABASE_ANON_KEY, SUPABASE_URL, hasSupabase } from './supabase/config';
import type { Product } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
function fromRow(r: any): Product {
  return {
    id: r.id,
    brand: r.brand,
    name: r.name,
    category: r.category,
    texture: r.texture,
    fragrance: r.fragrance,
    skinTypes: r.skin_types ?? [],
    keyIngredients: r.key_ingredients ?? [],
    shadeMax: r.shade_max,
    whiteCast: r.white_cast,
    imageUrl: r.image_url,
    tint: r.tint,
    love: r.love,
    complaint: r.complaint,
    expertRating: r.expert_rating === null || r.expert_rating === undefined ? null : Number(r.expert_rating),
    size: r.size ?? undefined,
    essentialOils: r.essential_oils ?? false,
    actives: r.actives ?? [],
    ingredients: r.ingredients ?? null,
    ingredientsUrl: r.ingredients_url ?? undefined,
    base: r.base ?? undefined,
    awards: r.awards ?? [],
    pricesChecked: r.prices_checked ?? undefined,
    ratingSource: r.rating_source ?? undefined,
    ratingUrl: r.rating_url ?? undefined,
    expertTake: r.expert_take,
    ratingClean: Number(r.rating_clean),
    ratingAll: Number(r.rating_all),
    reviewCount: r.review_count,
    siteCount: r.site_count,
    howTo: r.how_to ?? [],
    isSample: r.is_sample,
    prices: (r.prices ?? []).map((x: any) => ({ store: x.store, price: Number(x.price), url: x.url })),
    reviews: (r.reviews ?? []).map((x: any) => ({ source: x.source, rating: x.rating, body: x.body, skinType: x.skin_type, flag: x.flag })),
    experts: (r.expert_notes ?? []).map((x: any) => ({ who: x.who, source: x.source, take: x.take, verdict: x.verdict, url: x.url ?? undefined })),
    videos: (r.videos ?? [])
      .sort((a: any, b: any) => a.id - b.id)
      .map((x: any) => ({ platform: x.platform, videoId: x.video_id ?? undefined, title: x.title, creator: x.creator, url: x.url, type: x.type ?? 'review', sponsored: x.sponsored })),
  };
}

export const getAllProducts = cache(async (): Promise<Product[]> => {
  if (!hasSupabase) return (seed as any).products as Product[];
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await db
    .from('products')
    .select('*, prices(*), reviews(*), expert_notes(*), videos(*)')
    .order('name');
  if (error) {
    console.error('Supabase products error:', error.message);
    return (seed as any).products as Product[];
  }
  return (data ?? []).map(fromRow);
});

export async function getProduct(id: string): Promise<Product | null> {
  const all = await getAllProducts();
  return all.find((p) => p.id === id) ?? null;
}
