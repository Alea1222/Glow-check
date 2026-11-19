// Loads data/seed.json into your Supabase project.
// Usage:  npm run seed     (reads .env.local)
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
// Safe to run more than once: it replaces the products in the file and removes old sample rows.

import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

// tiny .env.local reader so we don't need another dependency
for (const file of ['.env.local', '.env']) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false } });
const { products } = JSON.parse(readFileSync('data/seed.json', 'utf8'));

const rowsOf = (fn) => products.flatMap(fn);
const insertSome = async (table, rows) => (rows.length ? db.from(table).insert(rows) : { error: null });
const check = (label, { error }) => {
  if (error) {
    console.error(`✗ ${label}:`, error.message);
    process.exit(1);
  }
};

// Check the database has the ingredient columns BEFORE deleting anything,
// so a missing migration can't leave the live site with no products.
const probe = await db.from('products').select('ingredients, ingredients_url, base, awards, prices_checked').limit(1);
if (probe.error) {
  console.error('✗ The database is missing some new columns.');
  console.error('  In Supabase: SQL Editor → New query → paste supabase/migrations/0003_ingredients.sql, 0004_awards.sql and 0005_prices_checked.sql → Run. Then run the seed again.');
  process.exit(1);
}

const ids = products.map((p) => p.id);
// child rows are removed by "on delete cascade"
check('clear old products', await db.from('products').delete().in('id', ids));
check('clear sample products', await db.from('products').delete().eq('is_sample', true));

check('products', await db.from('products').insert(products.map((p) => ({
  id: p.id, brand: p.brand, name: p.name, category: p.category, texture: p.texture,
  fragrance: p.fragrance, skin_types: p.skinTypes, key_ingredients: p.keyIngredients,
  shade_max: p.shadeMax, white_cast: p.whiteCast, image_url: p.imageUrl, tint: p.tint ?? '#F4F4F2',
  love: p.love, complaint: p.complaint, expert_rating: p.expertRating, expert_take: p.expertTake,
  rating_clean: p.ratingClean, rating_all: p.ratingAll, review_count: p.reviewCount,
  site_count: p.siteCount, how_to: p.howTo, is_sample: p.isSample,
  size: p.size ?? null, essential_oils: !!p.essentialOils, actives: p.actives ?? [], rating_source: p.ratingSource ?? null, rating_url: p.ratingUrl ?? null,
  ingredients: p.ingredients ?? null, ingredients_url: p.ingredientsUrl ?? null, base: p.base ?? null, awards: p.awards ?? [],
  prices_checked: p.pricesChecked ?? null,
}))));

check('prices', await insertSome('prices', rowsOf((p) =>
  p.prices.map((x) => ({ product_id: p.id, store: x.store, price: x.price, url: x.url })))));

check('reviews', await insertSome('reviews', rowsOf((p) =>
  p.reviews.map((r) => ({ product_id: p.id, source: r.source, rating: r.rating, body: r.body, skin_type: r.skinType, flag: r.flag })))));

check('expert notes', await insertSome('expert_notes', rowsOf((p) =>
  p.experts.map((e) => ({ product_id: p.id, who: e.who, source: e.source, take: e.take, verdict: e.verdict, url: e.url ?? null })))));

check('videos', await insertSome('videos', rowsOf((p) =>
  p.videos.map((v) => ({ product_id: p.id, platform: v.platform, video_id: v.videoId ?? null, type: v.type ?? 'review', title: v.title, creator: v.creator, url: v.url, sponsored: v.sponsored })))));

console.log(`✓ Loaded ${products.length} sample products into Supabase.`);
