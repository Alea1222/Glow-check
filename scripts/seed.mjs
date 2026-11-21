// Loads data/seed.json into your Supabase project.
// Usage:  npm run seed               (reads .env.local)
//         npm run seed -- --dry-run  (only reads the database and prints what would change)
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
// Safe to run more than once. It never deletes a product (users' saved items point at products),
// and adds new prices/reviews/videos before removing old ones. Details: scripts/seed-core.mjs.

import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { apply, describe, plan } from './seed-core.mjs';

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

const dryRun = process.argv.includes('--dry-run');
const db = createClient(url, key, { auth: { persistSession: false } });
const { products } = JSON.parse(readFileSync('data/seed.json', 'utf8'));

try {
  const p = await plan(db, products);
  console.log(describe(p));
  if (dryRun) {
    console.log('\nDry run: nothing was changed.');
    process.exit(0);
  }
  await apply(db, products, p);
  const after = await plan(db, products);
  if (after.add.length) throw new Error(`these products are still missing afterwards: ${after.add.join(', ')}`);
  console.log(`\n✓ Loaded ${products.length} products into Supabase.`);
} catch (e) {
  console.error(`✗ ${e.message}`);
  if (/does not exist|could not find .* column/i.test(e.message)) {
    console.error('  In Supabase: SQL Editor → New query → paste any of supabase/migrations/0003_ingredients.sql … 0007_video_chapters.sql not run yet → Run. Then run the seed again.');
  }
  console.error('  No product was deleted, and old prices/reviews/videos are only removed after their new rows are in, so the site keeps working. Fix the problem and run the seed again.');
  process.exit(1);
}
