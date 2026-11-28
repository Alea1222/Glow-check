// Turns a Supabase products row (with its prices, reviews, expert notes and videos) into a Product.
// Kept apart from lib/data.ts (which is server-only) so tests can check that what the seed writes
// comes back exactly as data/seed.json has it (tests/seed.test.ts).

import type { Product } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
// Child rows in the order they were added (= their order in seed.json). Postgres doesn't promise
// any order without one, and the order matters (independent reviews and videos come first).
const byId = (rows: any[] | null | undefined) => [...(rows ?? [])].sort((a, b) => a.id - b.id);

export function fromRow(r: any): Product {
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
    ratingClean: r.rating_clean === null ? null : Number(r.rating_clean),
    ratingAll: r.rating_all === null ? null : Number(r.rating_all),
    reviewCount: r.review_count ?? null,
    siteCount: r.site_count,
    howTo: r.how_to ?? [],
    isSample: r.is_sample,
    prices: byId(r.prices).map((x: any) => ({ store: x.store, price: Number(x.price), url: x.url })),
    reviews: byId(r.reviews).map((x: any) => ({ source: x.source, rating: x.rating, body: x.body, skinType: x.skin_type, flag: x.flag })),
    experts: byId(r.expert_notes).map((x: any) => ({ who: x.who, source: x.source, take: x.take, verdict: x.verdict, url: x.url ?? undefined })),
    videos: byId(r.videos).map((x: any) => ({
      platform: x.platform,
      videoId: x.video_id ?? undefined,
      title: x.title,
      creator: x.creator,
      url: x.url,
      type: x.type ?? 'review',
      sponsored: x.sponsored,
      sponsorReason: x.sponsor_reason ?? undefined,
      affiliate: x.affiliate ?? undefined,
      tags: x.tags?.length ? x.tags : undefined,
      thumbnail: x.thumbnail_url ?? undefined,
      channelUrl: x.channel_url ?? undefined,
      publishedAt: x.published_at ?? undefined,
      durationSec: x.duration_sec ?? undefined,
      chapters: x.chapters?.length ? x.chapters : undefined,
      startSec: x.start_sec ?? undefined,
      // bigint columns can arrive as strings
      views: x.views == null ? null : Number(x.views),
      likes: x.likes == null ? null : Number(x.likes),
      comments: x.comments == null ? null : Number(x.comments),
      statsCheckedAt: x.stats_checked_at ?? undefined,
      source: x.source ?? undefined,
    })),
  };
}
