// The seed logic, kept apart from the command line so tests can run it against a fake database
// (tests/seed.test.ts). Used by scripts/seed.mjs.
//
// Safety rules:
//  - Products are UPSERTED, never deleted. Users' saved_products rows point at products with
//    "on delete cascade", so deleting a product (even to re-insert it) would silently wipe every
//    user's saved copy of it.
//  - Each product's prices, reviews, expert notes and videos are replaced "new first": the new rows
//    are added, and only then are that product's old rows removed. If anything fails half-way, the
//    old rows are still there, so the live site never shows a product with no prices or videos.
//  - Products in the database that aren't in seed.json are left alone (and listed).
//  - Old sample products are only removed when nobody has saved them.

const CHILD_TABLES = ['prices', 'reviews', 'expert_notes', 'videos'];

export function productRow(p, now) {
  return {
    id: p.id, brand: p.brand, name: p.name, category: p.category, texture: p.texture,
    fragrance: p.fragrance, skin_types: p.skinTypes, key_ingredients: p.keyIngredients,
    shade_max: p.shadeMax, white_cast: p.whiteCast, image_url: p.imageUrl, tint: p.tint ?? '#F4F4F2',
    love: p.love, complaint: p.complaint, expert_rating: p.expertRating, expert_take: p.expertTake,
    rating_clean: p.ratingClean, rating_all: p.ratingAll, review_count: p.reviewCount,
    site_count: p.siteCount, how_to: p.howTo, is_sample: p.isSample,
    size: p.size ?? null, essential_oils: !!p.essentialOils, actives: p.actives ?? [], rating_source: p.ratingSource ?? null, rating_url: p.ratingUrl ?? null,
    ingredients: p.ingredients ?? null, ingredients_url: p.ingredientsUrl ?? null, base: p.base ?? null, awards: p.awards ?? [],
    prices_checked: p.pricesChecked ?? null, updated_at: now,
  };
}

export function childRows(products) {
  const rowsOf = (fn) => products.flatMap(fn);
  return {
    prices: rowsOf((p) => p.prices.map((x) => ({ product_id: p.id, store: x.store, price: x.price, url: x.url }))),
    reviews: rowsOf((p) => p.reviews.map((r) => ({ product_id: p.id, source: r.source, rating: r.rating, body: r.body, skin_type: r.skinType, flag: r.flag }))),
    expert_notes: rowsOf((p) => p.experts.map((e) => ({ product_id: p.id, who: e.who, source: e.source, take: e.take, verdict: e.verdict, url: e.url ?? null }))),
    videos: rowsOf((p) =>
      p.videos.map((v) => ({
        product_id: p.id, platform: v.platform, video_id: v.videoId ?? null, type: v.type ?? 'review', title: v.title, creator: v.creator, url: v.url, sponsored: v.sponsored,
        sponsor_reason: v.sponsorReason ?? null, affiliate: v.affiliate ?? null, tags: v.tags ?? [], thumbnail_url: v.thumbnail ?? null, channel_url: v.channelUrl ?? null,
        published_at: v.publishedAt ?? null, duration_sec: v.durationSec ?? null, views: v.views ?? null, likes: v.likes ?? null, comments: v.comments ?? null,
        stats_checked_at: v.statsCheckedAt ?? null, source: v.source ?? null, chapters: v.chapters ?? null, start_sec: v.startSec ?? null,
      })),
    ),
  };
}

/** Fails loudly on a Supabase error. */
function must(label, { data, error }) {
  if (error) throw new Error(`${label}: ${error.message}`);
  return data;
}

/** Reads the database and works out what the seed would change. Writes nothing. */
export async function plan(db, products) {
  must('check the 0003–0005 columns exist (run those migrations first)', await db.from('products').select('ingredients, ingredients_url, base, awards, prices_checked').limit(1));
  must('check the 0006 video columns exist (run that migration first)', await db.from('videos').select('sponsor_reason, tags, likes, stats_checked_at, source').limit(1));
  must('check the 0007 video columns exist (run that migration first)', await db.from('videos').select('chapters, start_sec').limit(1));
  const ids = products.map((p) => p.id);
  if (new Set(ids).size !== ids.length) throw new Error('seed.json has a duplicate product id');
  const live = must('read products', await db.from('products').select('id, is_sample'));
  const liveIds = new Set(live.map((r) => r.id));
  const fileIds = new Set(ids);
  const oldChildIds = {};
  const newChildRows = childRows(products);
  for (const t of CHILD_TABLES) {
    const old = must(`read ${t}`, await db.from(t).select(t === 'prices' ? 'id, product_id, store' : 'id').in('product_id', ids));
    // Prices are unique per (product, store), so they're upserted in place: only stores that are
    // no longer listed get removed. The other tables have no natural key: all old rows go.
    const kept = new Set(newChildRows.prices.map((r) => `${r.product_id}\u0000${r.store}`));
    oldChildIds[t] = (t === 'prices' ? old.filter((r) => !kept.has(`${r.product_id}\u0000${r.store}`)) : old).map((r) => r.id);
  }
  const samples = live.filter((r) => r.is_sample && !fileIds.has(r.id)).map((r) => r.id);
  const savedSamples = samples.length
    ? new Set(must('read saved samples', await db.from('saved_products').select('product_id').in('product_id', samples)).map((r) => r.product_id))
    : new Set();
  return {
    update: ids.filter((id) => liveIds.has(id)),
    add: ids.filter((id) => !liveIds.has(id)),
    untouched: [...liveIds].filter((id) => !fileIds.has(id) && !samples.includes(id)),
    removeSamples: samples.filter((id) => !savedSamples.has(id)),
    keepSavedSamples: samples.filter((id) => savedSamples.has(id)),
    oldChildIds,
    newChildRows,
  };
}

/** Applies a plan from plan(). */
export async function apply(db, products, p, now = new Date().toISOString()) {
  must('save products', await db.from('products').upsert(products.map((x) => productRow(x, now)), { onConflict: 'id' }));
  for (const t of CHILD_TABLES) {
    const rows = p.newChildRows[t];
    if (rows.length) {
      must(`add new ${t}`, t === 'prices' ? await db.from(t).upsert(rows, { onConflict: 'product_id,store' }) : await db.from(t).insert(rows));
    }
    const old = p.oldChildIds[t];
    // in chunks, to keep each request small
    for (let i = 0; i < old.length; i += 200) must(`remove old ${t}`, await db.from(t).delete().in('id', old.slice(i, i + 200)));
  }
  if (p.removeSamples.length) must('remove unsaved sample products', await db.from('products').delete().in('id', p.removeSamples));
}

export function describe(p) {
  const n = (t) => p.newChildRows[t].length;
  return [
    `Products: ${p.update.length} updated in place, ${p.add.length} added, 0 deleted.`,
    p.add.length ? `  Added: ${p.add.join(', ')}` : null,
    p.untouched.length ? `  Left as they are (not in seed.json): ${p.untouched.join(', ')}` : null,
    `Prices / reviews / expert notes / videos: ${n('prices')} / ${n('reviews')} / ${n('expert_notes')} / ${n('videos')} new rows added first, then ${CHILD_TABLES.map((t) => p.oldChildIds[t].length).join(' / ')} old rows removed (prices are updated in place).`,
    p.removeSamples.length ? `Old sample products removed (nobody saved them): ${p.removeSamples.join(', ')}` : 'Old sample products: none to remove.',
    p.keepSavedSamples.length ? `Old sample products KEPT because users saved them: ${p.keepSavedSamples.join(', ')}` : null,
    'Users’ saved products, profiles, shelves and routines: not touched.',
  ].filter(Boolean).join('\n');
}
